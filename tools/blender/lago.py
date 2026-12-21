"""Diorama del Lago. Esecuzione da Blender 4.5 LTS, senza librerie esterne."""
from pathlib import Path
import base64
import json
from math import sin, cos, pi, tau, sqrt, exp, atan2, hypot
import random
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from paesaggio import build_districts
from cielo import sky
from borgo import build_village
from trasporti import transport
DEST = ROOT / 'src/ui/three/lake/desktop/lago.glb'
SOURCE = Path(sys.argv[sys.argv.index('--') + 1]).resolve() if '--' in sys.argv else None
rng = random.Random(2661)
rng_np = np.random.default_rng(866)
R = 3.54
DROP = .19
CX, CZ = .8, 2.52

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
terrain = json.loads((ROOT / 'src/ui/three/diorami/lago.json').read_text())
N, WATER = terrain['n'], terrain['level']
H = np.frombuffer(base64.b64decode(terrain['heights']), '<u2').reshape((N,N))
H = terrain['lo'] + (terrain['hi']-terrain['lo'])*H.astype(np.float32)/65535


def ground(x,z):
    u,v = (x+4.5)*(N-1)/9, (z+4.5)*(N-1)/9
    i,j = min(N-2,max(0,int(u))), min(N-2,max(0,int(v)))
    a,b = u-i,v-j
    return float((1-b)*((1-a)*H[j,i]+a*H[j,i+1])+b*((1-a)*H[j+1,i]+a*H[j+1,i+1]))


def rgb(hexcolor):
    return tuple(((hexcolor >> k & 255)/255.)**2.2 for k in (16,8,0))


def shade(c,k):
    return tuple(min(1.,v*k) for v in c)


def mix(c,d,u):
    return tuple(a*(1-u)+b*u for a,b in zip(c,d))


def clamp(k):
    return max(0.,min(1.,k))


def periodic_noise(n,period):
    # Campi periodici con interpolazione cubica per nascondere le giunte.
    a = rng_np.random((period,period),dtype=np.float32)-.5
    x = np.arange(n,dtype=np.float32)*period/n
    i = x.astype(int)
    t = x-i
    t = t*t*(3-2*t)
    b = a[:,i]*(1-t)+a[:,(i+1)%period]*t
    return b[i]*(1-t[:,None])+b[(i+1)%period]*t[:,None]


def packed_image(name,pixels,linear):
    n = pixels.shape[0]
    image = bpy.data.images.new(name,n,n,alpha=False)
    if linear:
        image.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((n,n,4),dtype=np.float32)
    rgba[:,:,:3] = np.clip(pixels,0,1)
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    image.pack()
    return image


def stone_maps():
    # Un solo set condiviso da basalto, conci e sassi. Il colore del singolo
    # blocco e le ombre di contatto vengono cotti nei vertici, fuori dal gioco.
    n = 1024
    a,b,c,d,e,f,g,h = [periodic_noise(n,2**i) for i in range(3,11)]
    x = np.arange(n)*tau/n
    seams = np.sin(x[:,None]*11+3.1*a+2*b+1.9*c+.4*d)
    layers = np.exp(-14*abs(seams))*(.5+c)
    veins = np.maximum(0,.24-abs(b+.25*d))**2*9
    height = .54*a+.38*b+.26*c+.17*d+.105*e+.067*f+.041*g+.021*h-.14*layers+.06*veins
    dx = np.roll(height,1,1)-np.roll(height,-1,1)
    dy = np.roll(height,1,0)-np.roll(height,-1,0)
    normal = np.stack((dx*3.4,dy*3.4,np.ones_like(dx)),axis=2)
    normal /= np.linalg.norm(normal,axis=2)[:,:,None]
    grey = .813+.24*a+.138*b+.13*c+.12*d+.16*e+.09*f+.1*g+.14*h-.31*layers+.23*veins
    grain = np.stack((grey+.065*b,grey,grey-.06*a),axis=2)
    return (packed_image('Andesite - grana',grain,False),
            packed_image('Andesite - rilievo',.5+.5*normal,True))


maps = stone_maps()


def material(name,rough=.8,metal=0.,textured=False,ember=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes,links = m.node_tree.nodes,m.node_tree.links
    bs = nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metal
    vertex = nodes.new('ShaderNodeVertexColor')
    vertex.layer_name = 'Tinta'
    vertex.location = -790,340
    color = vertex.outputs['Color']
    if textured:
        albedo = nodes.new('ShaderNodeTexImage')
        albedo.image = maps[0]
        albedo.location = -820,80
        mul = nodes.new('ShaderNodeMixRGB')
        mul.blend_type = 'MULTIPLY'
        mul.inputs[0].default_value = 1.
        mul.location = -430,180
        links.new(color,mul.inputs[1])
        links.new(albedo.outputs[0],mul.inputs[2])
        color = mul.outputs[0]
        normal = nodes.new('ShaderNodeTexImage')
        normal.image = maps[1]
        normal.location = -820,-260
        unpack = nodes.new('ShaderNodeNormalMap')
        unpack.location = -410,-240
        unpack.inputs[0].default_value = .84
        links.new(normal.outputs[0],unpack.inputs['Color'])
        links.new(unpack.outputs[0],bs.inputs['Normal'])
    links.new(color,bs.inputs['Base Color'])
    if ember:
        bs.inputs['Emission Color'].default_value = (1,.117,.009,1)
        bs.inputs['Emission Strength'].default_value = 1.15
    return m


class Part:
    """Le coordinate degli strumenti sono quelle di Three. Z è l'altezza in Blender."""
    def __init__(self,name,mat):
        self.name,self.mat = name,mat
        self.points,self.faces,self.uv,self.color = [],[],[],[]

    def point(self,p,col,uv=None):
        x,y,z = p
        self.points.append((x,-z,y))
        self.uv.append(uv if uv is not None else (x*.9+y*.41,-z*.9+y*.75))
        self.color.append((*col,1.))
        return len(self.points)-1

    def face(self,*ids):
        self.faces.append(ids)

    def mesh(self,smooth=False):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(self.points,[],self.faces)
        data.update()
        data.materials.append(self.mat)
        indices = np.empty(len(data.loops),dtype=np.int32)
        data.loops.foreach_get('vertex_index',indices)
        uv = data.uv_layers.new(name='UV')
        uv.data.foreach_set('uv',np.asarray(self.uv,np.float32)[indices].ravel())
        col = data.color_attributes.new(name='Tinta',type='BYTE_COLOR',domain='POINT')
        col.data.foreach_set('color',np.asarray(self.color,np.float32).ravel())
        if smooth:
            for poly in data.polygons:
                poly.use_smooth = True
        obj = bpy.data.objects.new(self.name,data)
        scene.collection.objects.link(obj)
        return obj

    def block(self,lower,upper,col,faces=range(6)):
        # Contorno antiorario guardando dall'alto in coordinate Blender.
        ids = [self.point(p,shade(col,.82 if i<4 else 1.)) for i,p in enumerate(lower+upper)]
        corners = [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
        for side in faces:
            self.face(*(ids[j] for j in corners[side]))

    def dressed(self,lower,upper,col):
        # Smusso solo sui due fronti visibili del concio, fuga scura più arretrata.
        # I piani nascosti fra due blocchi adiacenti non richiedono un modificatore.
        corners = [Vector(p) for p in lower+upper]
        outer = [self.point(p,shade(col,.46)) for p in corners]
        for face in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(2,3,7,6)]:
            self.face(*(outer[k] for k in face))
        for face in [(1,2,6,5),(3,0,4,7)]:
            a,b,c,d = [corners[i] for i in face]
            normal = (b-a).cross(d-a).normalized()
            edge = []
            for j,k in enumerate(face):
                p = corners[k]
                offset = sum(((corners[face[l]]-p).normalized() for l in (j-1,(j+1)%4)),Vector())
                q = p+offset*.004+normal*.0038
                edge.append(self.point(q,shade(col,.85 if j<2 else 1.05)))
            self.face(*edge)
            for j,k in enumerate(face):
                self.face(outer[face[j-1]],outer[k],edge[j],edge[j-1])


basalt = material('Basalto e breccia',.87,textured=True)
andesite = Part('Vulcano',basalt)
lava = Part('Lava',material('Magma',.46,ember=True))
masonry = Part('Ponte',material('Pietra di Luserna',.82,textured=True))
sleepers = Part('Traversine',material('Larice e pietrisco',.84))
rail = Part('Binari',material('Acciaio brunito',.31,.78))
banks = Part('Rive',basalt)
reeds = Part('Canneto',material('Salice e giunco',.79))
surface = Part('Acqua',material('Lago',.26,.04))
falls = Part('Cascate',material('Acqua di sorgente',.22))


def rock(part,x,y,z,w,h,d,palette,steps=6):
    a0 = rng.uniform(0,tau)
    ring = []
    for i in range(steps):
        a = a0+i*tau/steps
        r = rng.uniform(.78,1.18)
        ring.append(part.point((x+w*r*cos(a),y+h*rng.uniform(-.29,.21),z-d*r*sin(a)),
                               shade(palette,rng.uniform(.49,.86))))
    top = part.point((x+.18*w,y+h,z-.21*d),shade(palette,1.16))
    bottom = part.point((x-.12*w,y-h,z+.1*d),shade(palette,.36))
    for j in range(steps):
        part.face(ring[j-1],ring[j],top)
        part.face(ring[j],ring[j-1],bottom)


def edifice():
    # Strati radiali erosi, caldera incavata e colate incassate nella parete.
    # Il bordo non è una circonferenza e il versante verso il ponte è più ripido.
    channels = [(.29,.92),(.96,.81),(1.72,.72),(2.49,.94),(3.37,.68),(4.23,.9),(5.4,.78)]
    def flow(a,t):
        return a+.064*sin(9*t+3*a)+.025*sin(23*t+2*a)+.052*t
    # Le vene secondarie si staccano dalle colate maggiori lungo le fratture.
    paths = [(a,0.,end,0.) for a,end in channels]
    for i,(a,end) in enumerate(channels):
        paths.append((a,.23+.08*(i%3),end-.05,(-1 if i%2 else 1)*.32))

    def centerline(b,start,end,fork,t):
        u = clamp((t-start)/(end-start))
        return flow(b,t)+fork*(u+.074*sin(4*pi*u))

    def profile(a,t):
        r0 = .273+.04*cos(3*a-.7)+.018*cos(7*a+.4)+.012*sin(13*a)
        ridge = .058*cos(9*a+2*t)+.049*sin(15*a-2*t)+.021*sin(31*a+5*t)+.015*sin(45*a-7*t)
        # Contrafforti di basalto discontinui e gradoni di tufo con altezze diverse.
        spine = abs(sin(6*a+.48*sin(5*a)+.46*sin(4*t+3*a)))
        rib = (.071+.04*sin(a*4+1))*spine**3
        bench = .029*np.tanh(3.6*sin(37*t+2.2*sin(4*a)+.48*cos(12*a)))
        r = r0+(.736+.143*sin(a*3+1))*t**1.6+ridge*(.23+sin(t*pi))
        r += (rib+bench)*sin(t*pi)+.052*t*cos(2*a+.2)
        channel = pi
        for b,start,end,fork in paths:
            if t<start or t>end+.045:
                continue
            da = a-centerline(b,start,end,fork,t)
            channel = min(channel,abs(atan2(sin(da),cos(da)))*(1.7 if fork else 1.))
        trench = exp(-((channel*(.24+.61*t)/.064)**2))
        r -= .029*trench
        crown = 1.328+.042*sin(5*a)+.023*sin(13*a)+.071*cos(3*a-.3)-.033*trench
        y = crown*(1-t)+.014*t+(.025*sin(8*a+14*t)+.012*sin(32*a-25*t)+.014*cos(57*t+8*a))*sin(t*pi)
        x,z = CX+r*cos(a)-.11*t*t,CZ+r*sin(a)-.09*sin(t*pi)
        # Gabarit libero sotto il viadotto e sopra i binari.
        lim = 3.28 if y>.51 else 3.36
        scale = min(1.,lim/hypot(x,z))
        return (x*scale,y,z*scale),ridge,trench

    last = []
    steps = 144
    for j in range(-4,45):
        t = max(0,j/44)
        row = []
        for i in range(steps+1):
            a = i*tau/steps
            (x,y,z),ridge,trench = profile(a,t)
            if j<0:
                u = -j/4
                x += (CX-x)*.28*u
                z += (CZ-z)*.28*u
                y += (1.116-y)*u
            value = .93+ridge*2.7+.12*cos(65*t+4*sin(5*a))+.09*cos(19*a)+rng.uniform(-.085,.085)
            col = mix(rgb(0x756460),rgb(0x393133),clamp(t*.64+.27+.3*sin(6*a-2*t)))
            green = clamp((t-.58)*3.4+.22*sin(14*a+.5)+.2*cos(28*t+6*a))
            col = mix(col,rgb(0x69743f),green*(1.-trench)*.73)
            col = mix(col,rgb(0xdc4c12),trench*.54*(1-t))
            if j<0:
                col = mix(col,rgb(0xca3512),.12-.13*j)
            col = shade(col,value*(1 if j>=0 else .58))
            row.append(andesite.point((x,y,z),col,(i/steps*4,1.52-1.86*t+j*.014)))
        if last:
            for i in range(steps):
                andesite.face(last[i],last[i+1],row[i+1],row[i])
        last = row

    # Pozzo effettivo sotto la corona, con bordo e centro di colori diversi.
    middle = lava.point((CX,1.23,CZ),rgb(0xffe994),(2.5,.5))
    ring = []
    for i in range(steps):
        a = tau*i/steps
        (rim_x,_,rim_z),_,_ = profile(a,0)
        ring.append(lava.point((CX+.93*(rim_x-CX),1.187,CZ+.93*(rim_z-CZ)),rgb(0xd84012),
                               (2.5+.5*cos(a),.5+.5*sin(a))))
    for i in range(steps):
        lava.face(middle,ring[i],ring[i-1])
    # Il formato glTF inverte l’asse V. Nel gioco V cresce lungo la discesa.
    # Un secondo dominio UV serve a distinguere il vortice nel cratere.
    for b,start,end,fork in paths:
        last = []
        segments = 31 if fork else 61
        for j in range(0 if fork else -1,segments+1):
            u = max(0,j)/segments
            t = start+(end-start)*u
            w = (.081-.058*t)*(.84+.16*sin(17*t+4*b))*min(1.,.04+12*(1-u))
            if fork:
                w *= .43
            row = []
            for side in (-1,0,1):
                a = centerline(b,start,end,fork,t)+side*w
                (x,y,z),_,_ = profile(a,t)
                delta = -.101 if j<0 else (.021 if fork else .018)
                col = rgb(0xb9360b if side else (0xff8b1c if fork else 0xffc14b))
                p = (x+delta*cos(a),1.205 if j<0 else y+.019,z+delta*sin(a))
                row.append(lava.point(p,col,(.5+.5*side,1-t if j>=0 else 1.068)))
            if last:
                for i in range(2):
                    lava.face(last[i],last[i+1],row[i+1],row[i])
            last = row

    # Pili di basalto fratturato fra i canali, con facce inclinate e coste chiare.
    for j in range(66):
        a = rng.uniform(0,tau)
        t = rng.uniform(.26,.86)
        (x,y,z),_,trench = profile(a,t)
        if trench>.19 or hypot(x,z)>3.18:
            continue
        w = rng.uniform(.029,.079)
        col = rgb(rng.choice([0x4b4041,0x765745,0x584c45,0x584942]))
        foot,top = [],[]
        for k in range(6):
            b = k*tau/6
            dx,dz = w*cos(b),-w*sin(b)
            foot.append(andesite.point((x+dx+w*cos(a),y-w*2.35,z+dz+w*sin(a)),shade(col,.52)))
            top.append(andesite.point((x+dx*.84-w*.51*cos(a),y+w*(1.46+.33*sin(b+a)),z+dz*.84-w*.51*sin(a)),shade(col,1.24)))
        andesite.face(*top)
        for k in range(6):
            andesite.face(foot[k-1],foot[k],top[k],top[k-1])
    for j in range(268):
        a = rng.random()*tau
        t = rng.uniform(.39,1)
        (x,y,z),_,trench = profile(a,t)
        if trench>.58 or hypot(x,z)>3.31:
            continue
        w = rng.uniform(.032,.146)*t
        rock(andesite,x,max(.04,y-.026),z,w,w*rng.uniform(.68,1.23),w*.96,
             rgb(rng.choice([0x59484a,0x443738,0x8e7260,0x696159])))
    for i in range(62):
        a = i*tau/62
        p,_,trench = profile(a,0)
        if trench<.42:
            rock(andesite,*p,.039,.037,.04,rgb(0x473b3a))


def cylindrical(a,y,r=R):
    return r*sin(a),y,r*cos(a)


def course(part,a,b,bottom,top,r0,r1,color,faces=range(6),dressed=False):
    def layer(y):
        return [cylindrical(u,y,r) for u,r in [(a,r0),(a,r1),(b,r1),(b,r0)]]
    if dressed:
        part.dressed(layer(bottom),layer(top),color)
    else:
        part.block(layer(bottom),layer(top),color,faces)


def bridge():
    step = tau/24
    palette = [0x96806d,0xa18b71,0x79685d,0xa6917d,0x796e63,0xb7a088]
    # Tratti in rilevato sulla terraferma. Le campate restano aperte sopra l’acqua.
    dry = [min(ground(r*sin(i*step+d),r*cos(i*step+d))
               for d in (-.06,0,.06) for r in (R-.12,R,R+.12))>.168 for i in range(24)]
    filled = [dry[i] and dry[(i+1)%24] for i in range(24)]
    shrub_sites = []
    def bank(a,b,i):
        last = []
        for j in range(11):
            angle = a+(b-a)*j/10
            width = .45+.056*cos(16*angle)+.063*sin(23*angle)
            row = []
            for side,height in [(-1,-.08),(-.78,.33),(-.56,.54),(-.35,.67),(-.205,.716),
                                (.205,.716),(.35,.67),(.56,.54),(.78,.33),(1,-.08)]:
                noise = .023*sin(36*angle+side*22)+.024*cos(26*angle-side*12)
                h = height+noise if abs(side)>.22 else height
                col = mix(rgb(0x756552),rgb(0x859051),clamp((h-.2)*2.1+noise*15))
                if h>.7:
                    col = rgb(0x6a594e)
                row.append(masonry.point(cylindrical(angle,h,R+side*width),shade(col,.97+.13*sin(angle*34))))
            if last:
                for k in range(len(row)-1):
                    masonry.face(last[k],last[k+1],row[k+1],row[k])
            if j==0 and not filled[i-1]:
                masonry.face(*reversed(row))
            if j==10 and not filled[(i+1)%24]:
                masonry.face(*row)
            last = row
        for j in range(14):
            angle = rng.uniform(a,b)
            d = rng.uniform(.199,.372)*rng.choice([-1,1])
            x,_,z = cylindrical(angle,0,R+d)
            shrub_sites.append((x,z))
    for i in range(24):
        a = i*step
        center = a+step*.5
        # Piedritti rastremati, basamento, imposta e cornice.
        if not (filled[i-1] and filled[i]):
            for j in range(3):
                w = .103-.008*j
                col = mix(rgb(0x49543d),rgb(rng.choice(palette)),.28+.32*j)
                course(masonry,a-w/R,a+w/R,.108+j*.105,.213+j*.105,R-w-.018,R+w+.018,col,dressed=True)
            course(masonry,a-.034,a+.034,-.025,.116,R-.144,R+.144,rgb(0x525247))
            course(masonry,a-.031,a+.031,.418,.46,R-.134,R+.134,rgb(0xb4a18c),dressed=True)
            # Rostri di protezione a pelo d’acqua e ciottoli ai piedi della pila.
            for d in (-1,1):
                def pier(y,w):
                    return [cylindrical(a+t*w/R,y,R+d*v) for t,v in
                            [(-d,.108),(-d*.33,.186),(d*.33,.186),(d,.108)]]
                masonry.block(pier(.02,.088),pier(.30,.069),rgb(0x656354))
                masonry.block(pier(.30,.074),pier(.34,.055),rgb(0x907c67))
                for k in range(3):
                    x,_,z = cylindrical(a+rng.uniform(-.041,.041),0,R+d*rng.uniform(.14,.226))
                    rock(banks,x,max(WATER-.016,ground(x,z)-.014),z,.072,.062,.065,rgb(0x77705a),5)
        if filled[i]:
            bank(a,a+step,i)
            # Muro di contenimento sotto il coronamento.
            for j in range(4):
                u = a+j*step/4
                course(masonry,u,u+step/4,.702,.843,R-.12,R+.12,rgb(rng.choice(palette)),faces=(3,5))
        else:
            count = 15
            for j in range(count):
                u,v = j*pi/count,(j+1)*pi/count
                key = j==count//2
                def stones(r):
                    return [cylindrical(center-r*cos(theta)/R,.445+(r-.036)*sin(theta),R+d)
                            for theta,d in [(u,-.117),(u,.117),(v,.117),(v,-.117)]]
                masonry.dressed(stones(.382),stones(.47 if key else .446),
                                rgb(0xd0bda1 if key else rng.choice(palette)))
            # Tamponamento fra estradosso e coronamento. Ogni fascia finisce
            # sul centro della pila senza lasciare fessure passanti.
            for d in (-1,1):
                for j in range(5):
                    a0 = center+d*(.018+(step*.5-.018)*j/5)
                    a1 = center+d*(.018+(step*.5-.018)*(j+1)/5)
                    def base(u):
                        dx = abs((u-center)*R)
                        return .438+.395*sqrt(max(0,1-(dx/.44)**2))
                    left,right = min(a0,a1),max(a0,a1)
                    def ring(top):
                        return [cylindrical(u,.847 if top else base(u),R+w)
                                for u,w in [(left,-.102),(left,.102),(right,.102),(right,-.102)]]
                    masonry.block(ring(False),ring(True),rgb(rng.choice(palette)),faces=(0,3,5))
        for j in range(4):
            u = a+j*step/4
            course(masonry,u+.0003,u+step/4-.0003,.836,.898,R-.139,R+.139,
                   rgb(rng.choice([0xb0a08c,0xa69787,0x968470])),dressed=True)
            course(sleepers,u,u+step/4,.896,.928,R-.118,R+.118,rgb(0x493e38),faces=(1,3,5))
        for j in range(10):
            u = a+(j+.5)*step/10
            course(sleepers,u-.0079,u+.0079,.925,.952,R-.116,R+.116,
                   rgb(rng.choice([0x774324,0x8c5a37,0x69412a,0x74492e])),faces=(1,2,3,4,5))
            # Attacchi bruniti sui due lati della traversina.
            for d in [-.071,.071]:
                course(rail,u-.0042,u+.0042,.948,.96,R+d-.023,R+d+.023,rgb(0x5c5145),faces=(1,2,4))
        if i%2==0 and not filled[i]:
            # Sotto il livello dell'impalcato, segnali d'ottone sul fronte esterno.
            course(rail,a-.006,a+.006,.594,.838,R+.114,R+.136,rgb(0x554634))
            course(rail,a-.01,a+.01,.694,.761,R+.138,R+.16,rgb(0xd8ab62))
    # Rotaie continue, quota 0.974 alla testa del ferro.
    for offset in (-.07,.07):
        previous = None
        for j in range(193):
            a = tau*j/192
            row = []
            for h,w in ((.952,-.007),(.965,-.007),(.965,-.012),(.974,-.012),
                        (.974,.012),(.965,.012),(.965,.007),(.952,.007)):
                row.append(rail.point(cylindrical(a,h,R+offset+w),rgb(0xd2c7af if h>.97 else 0x695a4d)))
            if previous:
                for k in range(1,8):
                    rail.face(previous[k-1],previous[k],row[k],row[k-1])
            previous = row
    # La testa del ferro passa a 0,784. La locomotiva legge la quota dal GLB.
    for part in (masonry,sleepers,rail):
        part.points = [(x,z,y-DROP*clamp((y-.11)/.33)) for x,z,y in part.points]

    # Ancorare i ciuffi alla superficie reale del rilevato dopo l’abbassamento.
    cliff = BVHTree.FromPolygons(masonry.points,masonry.faces)
    for x,z in shrub_sites:
        point = cliff.ray_cast((x,-z,1.),(0,0,-1),1.2)[0]
        if point is None or point.z<ground(x,z)-.06 or point.z>.66:
            continue
        size = rng.uniform(.063,.135)
        y = point.z-.024
        rock(banks,x,y,z,size*1.36,size*.73,size,rgb(rng.choice([0x82725b,0x798455,0x645c4d])),6)
        for k in range(2):
            c = rgb(rng.choice([0x52632d,0x7d913b,0x486136,0x3e5a36,0x9ea246]))
            rock(banks,x+size*.46*cos(k*3.),y+.036,z+size*.32*sin(4*k),size*.69,size*.68,size*.66,c,5)

    # Breve galleria in pietra a doppio portale. Il vano lascia libera la locomotiva.
    for end in (-1,1):
        for d in (-1,1):
            for j in range(4):
                x = R+d*.206
                def base(y):
                    return [(x+u,y-DROP,end*.199+v) for u,v in
                            [(-.039,-.202),(-.039,.202),(.039,.202),(.039,-.202)]]
                masonry.block(base(.891+.092*j),base(.981+.092*j),rgb(rng.choice(palette)))
        for j in range(13):
            def vault(r):
                return [(R-r*cos(t),1.25-DROP+r*sin(t),end*.198+z)
                        for t,z in [(j*pi/13,-.202),(j*pi/13,.202),((j+1)*pi/13,.202),((j+1)*pi/13,-.202)]]
            masonry.block(vault(.171),vault(.275 if j==6 else .252),rgb(rng.choice(palette)))


def waterfall(start,mouth,crest,width,ice):
    # Coordinate longitudinali in metri lungo la gola. La sezione trasversale
    # comprende l’alveo bagnato, i due cigli asciutti e i fianchi della falesia.
    x0,z0 = start
    dx,dz = mouth[0]-x0,mouth[1]-z0
    length = hypot(dx,dz)
    def here(t,v,h):
        return x0+t*dx-v*dz/length,h,z0+t*dz+v*dx/length

    # Due salti separati da una vasca. La pendenza aumenta verso il piede.
    def drop(t,a,b):
        return clamp((t-a)/(b-a))**1.85
    def level(t):
        k = .06*t+.57*drop(t,.19,.59)+.38*drop(t,.68,1.)
        return crest+(WATER-crest)*k
    def section(t):
        return width*(1.+.21*sin(t*12)+.28*t)
    def shift(t):
        return width*(.18*sin(6.6*t)+.06*cos(19*t))

    last = []
    for j in range(37):
        t = j/36
        row = []
        for v in [-3.34,-2.62,-2.12,-1.62,-1.26,-1,-.77,0,.77,1,1.26,1.62,2.12,2.62,3.34]:
            side = abs(v)
            cut = .024+.13*sin(pi*t)**2
            y = level(t)-cut
            if side>=1.:
                ridge = .134+.08*cos(v*5.2+t*9)+.052*sin(v*13+t*26)
                y = level(t)+ridge*clamp((side-1.)*3)-max(0.,side-1.6)**1.56*.38
                if side>3:
                    y = -.07
            offset = section(t)*v+shift(t)
            color = mix(rgb(0x424a48),rgb(0x938777),clamp((side-1)*1.48))
            if ice:
                color = mix(color,rgb(0xecefe9),clamp((y-.61)*3+sin(v*4+t*19)*.27))
            else:
                color = mix(color,rgb(0x72803d),clamp((side-1.35)*1.07+.42*sin(t*12+v)))
            row.append(banks.point(here(t,offset,y),shade(color,rng.uniform(.77,1.08))))
        if last:
            for k in range(len(row)-1):
                banks.face(last[k],last[k+1],row[k+1],row[k])
        else:
            for k in range(len(row)-1):
                def heel(idx):
                    x,z,_ = banks.points[row[idx]]
                    return banks.point((x,.035,-z),rgb(0x4c4945))
                banks.face(row[k+1],row[k],heel(k),heel(k+1))
        last = row

    for j in range(54):
        t = rng.uniform(.0,.91)
        offset = section(t)*rng.uniform(1.34,2.5)*rng.choice([-1,1])+shift(t)
        x,y,z = here(t,offset,level(t))
        s = rng.uniform(.046,.133)
        color = rng.choice([0x70685a,0x897d6a,0x544d42,0x555946])
        if ice and y>.63:
            color = rng.choice([0xbec4c6,0xe9f0f3,0x666a75])
        rock(banks,x,y,z,s*1.14,s*rng.uniform(.84,1.51),s,rgb(color),5)

    # La massa principale e i due rivoli laterali sono un solo oggetto animato.
    for band,(center,radius) in enumerate([(0,.79),(-.855,.09),(.85,.138)]):
        last = []
        for j in range(41):
            t = j/40
            row = []
            for k in range(7):
                u = k/3-1
                w = center+u*radius
                edge = abs(u)
                offset = w*section(t)+shift(t)
                h = level(t)+.008*sin(w*15+t*11)+.004*cos(t*22-w*5)
                white = clamp(.52*edge+.24*sin(w*19)+.68*exp(-((t-.6)/.1)**2))
                col = mix(rgb(0x518ca5),rgb(0xe9fffb),white)
                row.append(falls.point(here(t,offset,h),col,(w+.5+band*3,1-t)))
            if last:
                for k in range(len(row)-1):
                    falls.face(last[k],last[k+1],row[k+1],row[k])
            last = row


    # Schizzi alla foce. Le UV oltre 8 contengono direzione e fase balistica.
    for i in range(32):
        angle = tau*i/32
        radius = rng.uniform(.008,.024)
        x,z = mouth[0]+.13*cos(angle),mouth[1]+.09*sin(angle)
        ids = []
        for u,h,v in [(0,1.35,0),(-1,0,0),(0,0,1),(1,0,0),(0,0,-1),(0,-1,0)]:
            p = (x+u*radius,WATER+.017+h*radius,z+v*radius)
            ids.append(falls.point(p,rgb(0xc3e6ee),(9+i/32,1-(.618034*i)%1)))
        for j in range(1,5):
            falls.face(ids[0],ids[j],ids[j%4+1])
            falls.face(ids[5],ids[j%4+1],ids[j])


def water_garden():
    # Ninfee nelle piccole anse al riparo, fuori dalle rotte del battello.
    for x,z in [(-1.28,-.43),(.91,.42),(1.54,1.13),(-.86,2.81),(-2.87,-2.37)]:
        for i in range(14):
            angle = i*2.4
            r = .083*sqrt(i)
            u,v = x+r*cos(angle),z+r*sin(angle)*.72
            if ground(u,v)>WATER-.035 or hypot(u-CX,v-CZ)<1.:
                continue
            w = rng.uniform(.032,.068)
            col = rgb(rng.choice([0x779641,0x567b39,0x496a40,0x749254]))
            pivot = reeds.point((u,WATER+.006,v),shade(col,.59))
            for j in range(10):
                a = angle+j*.65
                p = reeds.point((u+w*cos(a),WATER+.01+.003*cos(a),v-w*.91*sin(a)),col)
                if j:
                    reeds.face(pivot,p-1,p)
            if i%5:
                continue
            for j in range(7):
                a = angle+j*tau/7
                pts = [reeds.point((u+s*cos(b),WATER+h,v-s*sin(b)),rgb(c)) for s,b,h,c in
                       [(.0,a,.014,0xffcb38),(.023,a-.59,.025,0xff8a94),
                        (.032,a,.046,0xffeddb),(.023,a+.59,.025,0xff9093)]]
                reeds.face(*pts)


def bake_contacts(objects):
    # Visibilità diffusa entro 25 cm. Calcolata una sola volta in Blender,
    # resta nei colori dei vertici anche nelle zone non coperte dall’ombra solare.
    verts,faces = [],[]
    for obj in objects:
        start = len(verts)
        verts.extend(v.co.copy() for v in obj.data.vertices)
        faces.extend([start+i for i in f.vertices] for f in obj.data.polygons)
    bvh = BVHTree.FromPolygons(verts,faces)
    directions = []
    for j in range(32):
        h = (j+.5)/16-1
        radius = sqrt(1-h*h)
        directions.append(Vector((radius*cos(j*2.39996),radius*sin(j*2.39996),h)))
    for obj in objects:
        mesh = obj.data
        col = mesh.color_attributes['Tinta'].data
        for v in mesh.vertices:
            normal = v.normal
            origin = v.co+normal*.003
            blocked = 0.
            for ray in directions:
                weight = ray.dot(normal)
                if weight<.06:
                    continue
                distance = bvh.ray_cast(origin,ray,.25)[3]
                if distance is not None:
                    blocked += weight*(1.-distance/.25)**1.28
            ao = max(.46,1.-.078*blocked)
            r,g,b,_ = col[v.index].color
            col[v.index].color = (r*ao,g*ao,b*(.94*ao+.06),1.)



def shoreline():
    # Calcola l'intersezione del rilievo con il livello idrico del gioco.
    # I canneti nascono in gruppi e seguono la riva, senza riempire il centro.
    for j in range(2,N-2):
        for i in range(2,N-2):
            if H[j,i]>WATER:
                continue
            if max(H[j-1,i],H[j+1,i],H[j,i-1],H[j,i+1])<=WATER:
                continue
            x,z = 9*i/(N-1)-4.5,9*j/(N-1)-4.5
            if hypot(x-CX,z-CZ)<.94 or min(abs(x-4.5),abs(z-4.5))<.08:
                continue
            cluster = sin(6*x+z*2)+.55*cos(9*z-x)+.32*sin(x*3+13*z)
            if cluster<-.84 or rng.random()>.63:
                continue
            h = rng.uniform(.026,.092)*(.86+.26*cluster)
            c = rgb(rng.choice([0x72816a,0x645d4c,0x8b806e,0x746e64,0xa49884]))
            rock(banks,x,WATER-.011,z,h*1.41,h,h*1.25,c,5)
            if cluster<.54:
                continue
            for k in range(5):
                a = rng.uniform(0,tau)
                u,v = x+.1*cos(a),z+.1*sin(a)
                y = ground(u,v)
                if y<.032 or y>.164 or max(abs(u),abs(v))>4.42:
                    continue
                height = rng.uniform(.056,.178)
                w = rng.uniform(.006,.014)
                col = rgb(rng.choice([0x557039,0x647338,0x58683f,0x798c44]))
                left = reeds.point((u-w*cos(a),y-.015,v-w*sin(a)),shade(col,.4))
                right = reeds.point((u+w*cos(a),y-.015,v+w*sin(a)),shade(col,.4))
                tip = reeds.point((u-.04*sin(a),y+height,v+.04*cos(a)),shade(col,1.3))
                reeds.face(left,right,tip)
                if k==1:
                    rock(reeds,u-.04*sin(a),y+height,v+.04*cos(a),.012,.03,.013,rgb(0x94642f),4)

    # Campo di distanza dalla riva, dalla base del vulcano e dai piloni.
    # Condiviso tra Blender e shader. La quota coincide con scie e imbarcazioni.
    j,i = np.indices(H.shape)
    x,z = i*9/(N-1)-4.5,j*9/(N-1)-4.5
    radius = np.hypot(x,z)
    arc = np.arctan2(x,z)*24/tau
    pillar = np.hypot(radius-R,(arc-np.round(arc))*R*tau/24)
    crater = np.hypot(x-CX,z-CZ)
    wet = (H<WATER)&(crater>.9)&(pillar>.112)
    dist = np.where(wet,48.,0.)
    for _ in range(28):
        pad = np.pad(dist,1,mode='edge')
        axial = np.minimum.reduce([pad[1:-1,:-2],pad[1:-1,2:],pad[:-2,1:-1],pad[2:,1:-1]])
        diagonal = np.minimum.reduce([pad[:-2,:-2],pad[2:,:-2],pad[:-2,2:],pad[2:,2:]])
        dist = np.minimum(dist,np.minimum(1+axial,sqrt(2)+diagonal))
    depth = np.clip(.74*dist/18+.26*np.clip((WATER-H)/.12,0,1),0,1)
    glow = np.exp(-((crater-.93)/.35)**2)
    occlusion = np.maximum(.48*np.exp(-((radius-R)/.27)**2),np.exp(-(pillar/.22)**2))
    keep = H<WATER+.015
    # In mezzo al lago una cella ogni due è sufficiente. Allungo la griglia
    # sotto il terreno per non perdere le anse sottili fra due campioni.
    pad = np.pad(keep,2,mode='edge')
    cover = np.logical_or.reduce([pad[v:v+N,u:u+N] for u in range(5) for v in range(5)])
    vertices = {}
    def vertex(i,j):
        if (i,j) not in vertices:
            vertices[i,j] = surface.point((x[j,i],WATER,z[j,i]),
                (depth[j,i],1.-occlusion[j,i]*.77,glow[j,i]),(i/(N-1),1-j/(N-1)))
        return vertices[i,j]
    for j in range(0,N-1,2):
        for i in range(0,N-1,2):
            if cover[j,i]:
                u,v = min(N-1,i+2),min(N-1,j+2)
                surface.face(vertex(i,j),vertex(i,v),vertex(u,v),vertex(u,j))


sky(Part,material,rgb,shade)
edifice()
bridge()
waterfall((-2.52,.17),(-1.78,.82),.892,.132,False)
waterfall((2.26,-1.61),(1.21,-.78),1.098,.131,True)
water_garden()
shoreline()
peaks,quay,glass,forest = build_districts(Part,material,ground,terrain,rgb,mix,shade,clamp,R)
castle,village,mill,rotor,windows = build_village(Part,material,ground,terrain,rgb,shade)
transport(Part,material,rgb,shade,sleepers,rail,R,.974-DROP,WATER)
bake_contacts([andesite.mesh(smooth=True),masonry.mesh(),sleepers.mesh(),banks.mesh(),
               peaks,quay,castle,village,mill])
lava.mesh(smooth=True)
rail.mesh()
reeds.mesh()
surface.mesh(smooth=True)
falls.mesh(smooth=True)

# Il livello di riferimento ha la stessa altezza anche nel file sorgente.
# Il colore della superficie nell'editor è acqua, gli attributi restano nel GLB.
water_node = surface.mat.node_tree.nodes.get('Principled BSDF')
water_node.inputs['Base Color'].default_value = (.043,.152,.213,1.)
for link in list(water_node.inputs['Base Color'].links):
    surface.mat.node_tree.links.remove(link)
water_node.inputs['Metallic'].default_value = .18

DEST.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(DEST),export_format='GLB',export_apply=True,
                          export_yup=True,export_cameras=False,export_lights=False,
                          export_vertex_color='ACTIVE',export_animations=False,
                          export_materials='EXPORT',export_image_format='AUTO')
print('Esportato',DEST,DEST.stat().st_size)


if SOURCE:
    # Riferimento per il modellatore. Il gioco possiede già il terreno completo.
    land = Part('Rilievo di riferimento · escluso dal GLB',material('Sottobosco',.94,textured=True))
    for j in range(N):
        for i in range(N):
            x,z = 9*i/(N-1)-4.5,9*j/(N-1)-4.5
            h = H[j,i]
            c = mix(rgb(0x6e6556),rgb(0x82944c),clamp((h-WATER)*7.))
            c = mix(c,rgb(0xa6a7a5),clamp((h-.39)*4.))
            k = land.point((x,h,z),shade(c,.93+.08*sin(x*5+z*2)+.08*cos(4*z-x)))
            if i and j:
                land.face(k-N-1,k-1,k,k-N)
    ground_mesh = land.mesh(smooth=True)
    ground_mesh.hide_select = True
    SOURCE.parent.mkdir(parents=True,exist_ok=True)
    scene.world = bpy.data.worlds.new('Tramonto sul Lago')
    scene.world.color = (.18,.21,.285)
    bpy.ops.object.light_add(type='SUN',location=(1,-4,7))
    sun = bpy.context.object
    sun.name = 'Sole radente'
    sun.rotation_euler = (.68,.14,-.56)
    sun.data.energy = 3.2
    sun.data.angle = .12
    bpy.ops.object.camera_add(location=(8.25,-9.6,6.8))
    camera = bpy.context.object
    camera.rotation_euler = (Vector((.1,-.24,.39))-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.lens = 36
    scene.camera = camera
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1200
    scene.render.resolution_percentage = 100
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE),compress=True)
