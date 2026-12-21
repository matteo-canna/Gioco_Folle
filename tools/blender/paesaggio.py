"""Paesaggio del Lago per Blender. Tutte le quote sono in coordinate del gioco."""
from math import cos, sin, tau, pi, hypot, sqrt
import json
from pathlib import Path
import random

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def build_districts(Part, material, ground, terrain, rgb, mix, shade, clamp, rail_radius):
    rng = random.Random(73164)
    peaks = Part('Vette',material('Granito e neve',.91,textured=True))
    quay = Part('Terrazze',material('Pietra chiara e titanio',.68,.12))
    glass = Part('Metropoli',material('Vetro riflettente',.23,.29))
    leaves = Part('Bosco',material('Chiome e sottobosco',.94))

    def extrusion(part,lower,upper,color,uv=None,cap=True):
        # Contorno orario sul piano x,z. Il fondo poggia sempre su un altro pezzo.
        low = [part.point(p,shade(color,.74),uv) for p in lower]
        top = [part.point(p,color,uv) for p in upper]
        for j in range(len(top)):
            part.face(low[j-1],low[j],top[j],top[j-1])
        if cap:
            part.face(*top)

    def bar(part,start,end,r,color,uv=None,sides=5):
        a,b = Vector(start),Vector(end)
        axis = (b-a).normalized()
        u = axis.orthogonal().normalized()*r
        v = axis.cross(u)
        ring = [u*cos(tau*i/sides)+v*sin(tau*i/sides) for i in range(sides)]
        extrusion(part,[a+d for d in ring],[b+d for d in ring],color,uv)

    def polygon(part,x,z,bottom,top,r,sides,angle,color,uv=None,taper=1.):
        def layer(y,scale):
            return [(x+scale*r*cos(angle+j*tau/sides),y,z-scale*r*sin(angle+j*tau/sides))
                    for j in range(sides)]
        extrusion(part,layer(bottom,1.),layer(top,taper),color,uv)

    # La sponda della città segue l'isola fra il Grand Hotel e la via del battello.
    # I tre gradoni proiettano un'ombra continua lungo la passeggiata a lago.
    cx,cz = -1.565,-1.585
    def waterfront(y,r):
        return [(cx+r*cos(t)*(.982+.06*cos(3*t)),y,cz-r*sin(t)*(.795+.055*sin(4*t)))
                for t in (tau*i/48 for i in range(48))]
    for base,h,r,r2,c in [(-.045,.166,1.008,.993,0x535761),(.166,.211,1.012,.98,0xae9281),
                            (.211,.273,.973,.959,0x546457),(.273,.307,.932,.922,0xb7ada0)]:
        extrusion(quay,waterfront(base,r),waterfront(h,r2),rgb(c))
    for j in range(26):
        t = j*tau/26
        x,z = cx+.88*cos(t),cz-.677*sin(t)
        polygon(quay,x,z,.30,.367,.014,5,0,rgb(0x514b49))
        polygon(glass,x,z,.36,.392,.023,6,0,rgb(0xffcf82),(10.,.5),.72)

    # UV di facciata in unità di finestra. Il programma GPU disegna spallette,
    # vetri e uffici accesi sulla stessa superficie, senza un oggetto per luce.
    def tower(i,x,z,height,w,d,angle,paint,accent,style):
        def local(a,h,b):
            return x+a*cos(angle)+b*sin(angle),h,z-a*sin(angle)+b*cos(angle)
        def contour(y,r,lean=0.,slope=0.):
            bevel = .39 if style==2 else .21
            coords = [(-1+bevel,-1),(-1,-1+bevel),(-1,1-bevel),(-1+bevel,1),
                      (1-bevel,1),(1,1-bevel),(1,-1+bevel),(1-bevel,-1)]
            return [local(a*w*r+lean,y+slope*(.5+.5*a),b*d*r) for a,b in coords]
        def trim(y,r,h,tint,lit=False,lean=0.,slope=0.):
            extrusion(glass if lit else quay,contour(y,r,lean,slope),contour(y+h,r,lean,slope),
                      rgb(tint),(10.+i*.043,1-y) if lit else None)
        trim(.303,1.14,.064,0x536375)
        trim(.367,1.095,.032,0xd1c4ab)
        trim(.399,1.025,.016,accent,True)
        floor = .41
        steps = [(1.,height*.67),(.84,height*.24),(.64,height*.09)] if style==1 else [(1.,height)]
        for tier,(radius,h) in enumerate(steps):
            slope = .21*h if style==0 else .0
            lean = .045 if style==0 else .0
            lower = contour(floor,radius)
            end = radius*(.83 if style==0 else .96)
            upper = contour(floor+h,end,lean,slope)
            for k in range(8):
                a,b,c,e = lower[k-1],lower[k],upper[k],upper[k-1]
                width = max(1,round((Vector(b)-Vector(a)).length/.042))
                offset = (k*2+i*3)%8
                col = shade(rgb(paint),.86+.13*cos(k*2.7+i))
                glass.face(*(glass.point(p,shade(col,light),(u,1-(p[1]-floor)*14-offset))
                             for p,light,u in [(a,.52,0),(b,.52,width),(c,1.32,width),(e,1.32,0)]))
                if k%2==1:
                    # Montanti in rilievo, due luminosi sulle torri principali.
                    lit = k%4==1 and i%3!=2
                    bar(glass if lit else quay,b,c,.011 if lit else .008,
                        rgb(accent if lit else 0x92adbc),(10.+i*.043,.5) if lit else None,4)
            floor += h
            trim(floor-.023,end+.032,.031,0x9ebac2,False,lean,slope)
            trim(floor+.008,end+.024,.017,accent,True,lean,slope)
            floor += .025
        if style!=0:
            trim(floor,end*.81,.046,0x304455)
            if i%2==0:
                bar(quay,(x,floor,z),(x,floor+.207,z),.012,rgb(0xbbcfdd))
                polygon(glass,x,z,floor+.20,floor+.24,.018,6,0,rgb(0xff7361),(11.,.2),.62)
        # Giardini pensili e logge orizzontali.
        if style==2:
            for j in range(1,4):
                trim(.41+height*j*.235,1.042,.016,0x7796a7)
                trim(.427+height*j*.235,1.036,.009,accent,True)

    skyline = [
        (-1.64,-1.67,1.71,.161,.155,.39,0x407995,0x8beef5,0),
        (-1.27,-1.79,1.48,.142,.137,.42,0x56648d,0xc0adff,1),
        (-1.98,-1.64,1.06,.139,.129,.21,0x48677f,0x58ddff,2),
        (-1.81,-2.015,.98,.134,.109,.42,0x4c8381,0x81ffda,1),
        (-1.50,-2.09,.77,.107,.116,.42,0x716588,0xf793ce,2),
        (-1.35,-1.408,.87,.121,.133,.4,0x376b79,0x6fe3ce,0),
        (-1.73,-1.292,.78,.133,.116,.5,0x55567c,0xe89aec,2),
        (-1.098,-2.028,.64,.087,.09,.35,0x4a6084,0x9baeff,0),
        (-2.107,-1.961,.60,.111,.091,.31,0x665c82,0xf9a8d7,1),
        (-2.069,-1.305,.57,.110,.114,.34,0x37617b,0x82dcff,0),
        (-1.427,-1.115,.45,.12,.086,.36,0x374963,0xffcb93,1),
        (-1.029,-1.619,.46,.089,.129,.36,0x3e716e,0x87f2c5,2)]
    for i,building in enumerate(skyline):
        tower(i,*building)

    # Ruota panoramica sul molo. I contrassegni nelle UV separano
    # i cerchi rotanti dalle cabine, che restano verticali.
    hub = Vector((-.906,.695,-1.278))
    axis = Vector((.64,0,-.768375)).normalized()
    front = Vector((-axis.z,0,axis.x))
    up = Vector((0,1,0))
    polygon(quay,hub.x,hub.z,.055,.325,.234,12,.06,rgb(0x55606a))
    for side in (-1,1):
        for sign in (-1,1):
            bar(quay,hub+axis*(.168*sign)+front*(side*.091)-up*.38,hub+front*(side*.069),.018,rgb(0x52566e))
        last = None
        for j in range(49):
            a = tau*j/48
            end = hub+axis*(.307*cos(a))+up*(.307*sin(a))+front*(side*.052)
            if last is not None:
                bar(glass,last,end,.009,rgb(0xf1aef5 if side>0 else 0x88daf7),(12.,1.),4)
            if j%4==0 and j<48:
                bar(glass,hub+front*(side*.052),end,.004,rgb(0x9c9bc8),(12.,1.),4)
            last = end
    bar(quay,hub-front*.09,hub+front*.09,.038,rgb(0xffca87),sides=10)
    for j in range(12):
        a = tau*j/12
        pos = hub+axis*(.307*cos(a))+up*(.307*sin(a))
        polygon(glass,pos.x,pos.z,pos.y-.052,pos.y+.012,.044,6,.47,
                rgb([0xf19ac4,0x60cbc8,0xffb35e][j%3]),(13.,1-j/12))


    # Un solo rilievo continuo. La roccia affiora sui versanti ripidi,
    # la neve si accumula nelle conche e sulle creste rivolte a nord.
    xs,zs = np.linspace(.90,4.35,76),np.linspace(-4.18,-.21,87)
    X,Z = np.meshgrid(xs,zs)
    bed = np.array([[ground(x,z) for x in xs] for z in zs])
    def smooth(a,b,s):
        u = np.clip((s-a)/(b-a),0.,1.)
        return u*u*(3-2*u)

    summits = [
        (2.12,-2.16,1.66,.895,.899,.54),
        (1.64,-2.48,1.13,.685,.771,.24),
        (2.522,-1.757,1.34,.687,.742,.91),
        (2.817,-1.105,1.06,.674,.632,1.43),
        (1.696,-1.564,.832,.706,.69,.07),
        (2.696,-3.117,1.023,.832,.854,.62),
        (3.119,-2.494,.863,.65,.743,.87)]
    rise = np.zeros_like(X)
    for x,z,h,w,d,phase in summits:
        u,v = (X-x)/w,(Z-z)/d
        r = np.hypot(u,v)
        a = np.arctan2(v,u)
        # Nervature radiali, faglie trasversali e selle tra cime vicine.
        fold = a+phase+.141*np.sin(4*r+phase)+.064*np.cos(8*a+3*r)
        tooth = .15*np.cos(5*fold)+.116*np.sin(9*fold)+.065*np.cos(15*fold+.36)
        cut = np.abs(np.sin(18*u+11*v+.82*np.sin(15*v)))
        mass = h*np.maximum(0.,1.-r*(1.+tooth))**1.48
        mass *= 1.-.084*cut*smooth(.0,.24,r)
        rise = np.maximum(mass,rise)+.105*np.minimum(mass,rise)
    snowfield = np.exp(-((X-2.27)/1.23)**2-((Z+1.93)/1.51)**2)
    weathering = .039*np.sin(19*X-3*Z)*np.cos(21*Z+9*X)+.027*np.sin(X*34+12*Z)
    height = rise+snowfield*(.205+weathering)
    # Sede ferroviaria in trincea, area libera sotto le cabine e sotto la
    # cascata. La gola termina sulla sponda esistente e non chiude il lago.
    clearance = smooth(.157,.363,np.abs(np.hypot(X,Z)-rail_radius))
    corridor = np.clip((1.68-Z)/4.25,0.,1.)
    cable = np.abs(X-4.18+1.24*corridor)
    ceiling = 1.38+1.12*corridor-.51*corridor*(1.-corridor)-.52
    stream = np.clip(((2.26-X)*1.05+(Z+1.61)*.83)/(1.05**2+.83**2),0.,1.)
    valley = np.hypot(X-2.26+1.05*stream,Z+1.61-.83*stream)
    height *= smooth(.015,.38,valley)*.96+.04
    height = np.minimum(height,np.maximum(0.,ceiling-bed)+2.*smooth(.36,.67,cable))
    height *= clearance*smooth(.10,.22,bed)
    height *= smooth(.90,1.16,X)*smooth(-4.18,-3.73,Z)*smooth(.21,.56,-Z)*smooth(-4.35,-3.95,-X)
    # Morbide cornici sopra gli spigoli più taglienti.
    pad = np.pad(height,1,mode='edge')
    height = .62*height+.095*(pad[:-2,1:-1]+pad[2:,1:-1]+pad[1:-1,2:]+pad[1:-1,:-2])
    Y = bed+height-.014
    # Marcatura delle rocce e delle zone di accumulo prima dell’esportazione.
    dy,dz = np.gradient(Y,zs[1]-zs[0],xs[1]-xs[0])
    slope = np.hypot(dy,dz)
    snow = smooth(.14,.55,height+.49*snowfield+.092*np.cos(18*X+Z*9)+.054*np.sin(34*Z))
    snow *= 1.-.79*smooth(1.43,3.1,slope+.37*dy+weathering*7)
    snow = np.maximum(snow,smooth(1.49,1.82,Y)*.91)
    ids = {}
    def summit_vertex(i,j):
        if (i,j) in ids:
            return ids[i,j]
        x,h,z = xs[i],Y[j,i],zs[j]
        shade_rock = .9+.108*sin(39*h+3*x+2*z)+.074*sin(24*x+36*z)
        gravel = mix(rgb(0x737961),rgb(0x546074),clamp(height[j,i]*3.42+.26))
        rock = shade(gravel,shade_rock)
        ice = mix(rgb(0xa6c8dc),rgb(0xfffdfb),clamp(.65+.16*dy[j,i]+.11*h))
        col = mix(rock,ice,snow[j,i])
        idx = peaks.point((x,h,z),col,(x*1.14+h*.31,-z*1.25+h*.45))
        ids[i,j] = idx
        return idx
    for j in range(len(zs)-1):
        for i in range(len(xs)-1):
            if np.max(height[j:j+2,i:i+2])<=.009:
                continue
            a,b,c,d = [summit_vertex(i+u,j+v) for u,v in [(0,0),(0,1),(1,1),(1,0)]]
            if abs(Y[j,i]-Y[j+1,i+1])<abs(Y[j+1,i]-Y[j,i+1]):
                peaks.face(a,b,c)
                peaks.face(a,c,d)
            else:
                peaks.face(a,b,d)
                peaks.face(d,b,c)
    mountain = BVHTree.FromPolygons(peaks.points,peaks.faces)
    def altitude(x,z):
        y = ground(x,z)
        if x>.9 and z<-.21:
            p = mountain.ray_cast((x,-z,3.),(0,0,-1),3.)[0]
            if p is not None:
                y = max(y,p.z)
        return y

    # Passerella vetrata fra l’isola e il belvedere ai piedi del ghiacciaio.
    # Le guide di luce condividono il materiale delle torri, senza luci puntiformi.
    def footbridge(t):
        k = 1.-t
        x = -.945*k**3+3*(-.414)*k*k*t+3*1.014*k*t*t+1.251*t**3
        z = -2.01*k**3-3*2.88*k*k*t-3*2.74*k*t*t-1.228*t**3
        h = .327+.414*sin(pi*t)**.83
        return Vector((x,h,z))
    previous = []
    for j in range(65):
        t = j/64
        p = footbridge(t)
        tangent = footbridge(min(t+.01,1.))-footbridge(max(t-.01,0.))
        cross = Vector((-tangent.z,0,tangent.x)).normalized()
        row = [quay.point(p+d*cross+up*h,rgb(0x465269 if h<0 else 0x829bac))
               for d,h in [(-.073,-.032),(-.073,0),(.073,0),(.073,-.032)]]
        for side in (-1,1):
            c = rgb(0x68d3ff if side>0 else 0xf98db1)
            row.extend(glass.point(p+side*cross*d+up*h,c,(14.,1-t if side>0 else t))
                       for d,h in [(.058,.027),(.076,.027),(.076,.001)])
        if previous:
            for k in range(4):
                u = (k+1)%4
                quay.face(previous[k],previous[u],row[u],row[k])
            for k in [4,5,7,8]:
                ids = [previous[k],previous[k+1],row[k+1],row[k]]
                glass.face(*(list(reversed(ids)) if k<7 else ids))
        if j%8==0:
            floor = altitude(p.x,p.z)
            polygon(quay,p.x,p.z,floor-.053,p.y-.018,.046,7,0,rgb(0x606779),taper=.74)
            if j in (0,64):
                polygon(quay,p.x,p.z,floor-.053,p.y,.153,12,0,rgb(0x9ca5b1))
        previous = row

    # Lastre e speroni in primo piano con cornici di neve inclinate.
    for j in range(94):
        x,z = rng.uniform(1.35,3.14),rng.uniform(-3.23,-.52)
        y = altitude(x,z)
        if y<.47 or abs(hypot(x,z)-rail_radius)<.278 or hypot(x-2.26,z+1.61)<.27:
            continue
        w = rng.uniform(.033,.087)
        angle = rng.uniform(0,tau)
        shape = [(w*cos(angle+tau*k/5),w*.71*sin(-angle-tau*k/5)) for k in range(5)]
        floor = [(x+u,y-.18,z+v) for u,v in shape]
        ledge = [(x+u*.88,y+w+.32*u,z+v) for u,v in shape]
        cap = [(x+u*.61,y+1.44*w+.35*u,z+v) for u,v in shape]
        extrusion(peaks,floor,ledge,rgb(0x68768b),cap=False)
        extrusion(peaks,ledge,cap,rgb(0xe6f3ff))


    # Le UV delle chiome codificano flessione e tintura stagionale. La neve
    # sulle fronde si muove col ramo e mantiene il proprio colore in autunno.
    def canopy(x,y,z,h,w,col,kind,amount):
        count = 7 if kind=='fir' else 6
        angle = rng.random()*tau
        previous = []
        if kind=='fir':
            profile = [(0.,.39,.45),(.16,1.,.79),(.51,.68,.94),(.96,.105,1.3)]
        else:
            profile = [(0.,.32,.48),(.26,.88,.7),(.64,1.,1.),(.95,.48,1.27)]
        for k,(v,r,light) in enumerate(profile):
            row = []
            for j in range(count):
                a = angle+j*tau/count+.18*k
                radius = r*w*rng.uniform(.81,1.12)
                tip = h*(v+rng.uniform(-.08,.08))
                stem = (.096*v if kind=='fir' else .23*v)*w
                p = (x+radius*cos(a)+stem,y+tip,z-radius*sin(a))
                tint = shade(col,light*rng.uniform(.85,1.12))
                if kind=='fir' and amount==0. and k>=2:
                    tint = mix(tint,rgb(0xe4f6ff),.79 if k==2 else 1.)
                row.append(leaves.point(p,tint,(.17+.77*v,1-amount)))
            if previous:
                for j in range(count):
                    leaves.face(previous[j-1],previous[j],row[j],row[j-1])
            else:
                leaves.face(*reversed(row))
            previous = row
        leaves.face(*previous)

    def tree(x,y,z,h,kind):
        pine = kind in ('fir','snow')
        bark = rgb(0x5d483b if pine else 0x684d31)
        polygon(quay,x,z,y-.064,y+h*.63,h*.049,5,.3,bark,taper=.61)
        if pine:
            tone = rgb(rng.choice([0x245349,0x356156,0x264f41,0x3e644d]))
            for i,(base,w) in enumerate([(.095,.324),(.394,.239),(.633,.161)]):
                canopy(x,y+h*base,z,h*(.50-.057*i),h*w,shade(tone,.81+.19*i),'fir',
                       0. if kind=='snow' else .44)
        elif kind=='cypress':
            canopy(x,y+h*.12,z,h*.93,h*.153,rgb(0x436b3a),'cypress',.44)
        else:
            tint = rgb(rng.choice([0x89a542,0x66893f,0x579045,0x749035,0x437338]))
            angle = rng.random()*tau
            for i in range(3):
                u = angle+i*tau/3
                r = h*(.032 if i==2 else .188)
                canopy(x+r*cos(u),y+h*(.25+.11*i),z+r*sin(u),h*.54,h*(.296-.028*i),
                       shade(tint,.81+.17*i),'oak',1.)

    # Riferimenti importati dal percorso effettivo delle strade. Teniamo
    # liberi anche i mazzi, il mulino, l'albergo, la funivia e le due cascate.
    layout = json.loads(Path(__file__).with_name('tracciati.json').read_text())
    roads = np.array(layout['paths'])
    footprints = []
    def place(x,z,size,alpine=False):
        if max(abs(x),abs(z))>4.33 or abs(hypot(x,z)-rail_radius)<.346:
            return
        if ground(x,z)<.135 or hypot(x-.8,z-2.52)<1.02:
            return
        if ((x-cx)/1.12)**2+((z-cz)/.94)**2<1:
            return
        if (-3.46<x<-1.95 and -1.18<z<.034) or hypot(x+2.797,z-.755)<.48:
            return
        if (x>2.25 and z>1.91) or (x<-1.88 and z<-2.01):
            return
        if abs(x-4.18+1.24*clamp((1.68-z)/4.25))<.43 and -2.91<z<1.96:
            return
        if hypot(x+.44,z+2.974)<.37 or (x>2.92 and z<-3.21) or hypot(x-3.93,z+1.69)<.411:
            return
        for a,b,u,v in [(-2.52,.17,.74,.65),(2.26,-1.61,-1.05,.83)]:
            k = clamp(((x-a)*u+(z-b)*v)/(u*u+v*v))
            if hypot(x-a-k*u,z-b-k*v)<.296:
                return
        y = altitude(x,z)
        if y>1.04 or np.min((x-roads[:,0])**2+(z-roads[:,1])**2)<.148**2:
            return
        if any(abs(a-x)<w/2+.102 and abs(b-z)<d/2+.102 for a,b,w,d,*_ in terrain['houses']):
            return
        if any(hypot(x-a,z-b)<.102*(size+v) for a,b,v in footprints):
            return
        footprints.append((x,z,size))
        snow = alpine or (x>1.22 and z<-.59 and y>.357)
        kind = 'snow' if snow else 'fir' if x<-2.1 or z<-3. or rng.random()<.28 else rng.choice(['oak','oak','cypress'])
        tree(x,y,z,size*(.384 if kind in ('snow','fir') else .32),kind)

    for x,z,s in layout['sites']:
        place(x,z,s)
    for x,z,r,n in [(2.5,-1.87,1.3,112),(2.6,-2.94,1.17,64),
                    (-2.77,.221,.84,36),(-2.14,.28,.59,28),
                    (2.12,2.1,.81,26),(-.08,-2.77,.74,30),
                    (1.71,2.94,1.13,32),(-2.93,3.54,.9,28),
                    (-3.86,.467,.75,19),(-.15,3.79,.627,20)]:
        for i in range(n):
            angle = 2.4*i+rng.uniform(-.19,.19)
            dist = r*sqrt(i/n)
            place(x+dist*cos(angle),z+dist*sin(angle),rng.uniform(.61,1.24),x>1 and z<0)
    # Piccoli boschi nei ritagli di terra fra paese, acqua e binari.
    for a,b,w,d in [(-.23,-1.83,.81,.41),(1.85,1.92,.81,.59),(-2.81,.25,.49,.59),
                    (1.23,-2.36,.63,.66),(-2.15,3.79,.94,.33),(2.24,2.77,.5,.75)]:
        for i in range(56):
            place(a+rng.uniform(-w,w),b+rng.uniform(-d,d),rng.uniform(.48,.82))

    # Sottobosco in gruppi irregolari, sempre ancorato al rilievo.
    for x,z,size in footprints:
        if altitude(x,z)>.46 or rng.random()>.79:
            continue
        angle = rng.uniform(0,tau)
        for j in range(3):
            a = angle+j*.55
            r = rng.uniform(.066,.177)*size
            u,v = x+r*cos(a),z+r*sin(a)
            if ground(u,v)<.106 or np.min((u-roads[:,0])**2+(v-roads[:,1])**2)<.099**2:
                continue
            y = altitude(u,v)
            h = rng.uniform(.055,.105)
            tint = rgb(rng.choice([0x668237,0x899f36,0x526d32,0x9eae4b]))
            low = [leaves.point((u+h*cos(tau*k/6),y-.017,v-h*sin(tau*k/6)),shade(tint,.48),(.06,.27))
                   for k in range(6)]
            top = leaves.point((u+.014,y+h,v-.009),shade(tint,1.35),(.28,.29))
            for k in range(6):
                leaves.face(low[k-1],low[k],top)
            if j==1:
                for k in range(3):
                    a = k*tau/3
                    center = Vector((u+.032*cos(a),y+h*.73,v+.032*sin(a)))
                    tint = rgb([0xffdda3,0xfffcde,0xd78cc4][k])
                    bud = [leaves.point(center+.013*Vector(d),tint,(.28,1.)) for d in
                           [(0,1.36,0),(-1,0,0),(0,0,1),(1,0,0),(0,0,-1)]]
                    for side in range(4):
                        leaves.face(bud[0],bud[side+1],bud[1+(side+1)%4])
    for j in range(9):
        t = 1.65+j*.296
        tree(cx+.83*cos(t),.307,cz-.635*sin(t),rng.uniform(.12,.22),'oak')
    print('Alberi sul terreno:',len(footprints),'e 9 sul lungolago')

    # Le parti opache restano nella cache statica. Chiome e vetrate hanno
    # un lotto ciascuno, indipendentemente da quanti oggetti sono presenti.
    return peaks.mesh(smooth=True),quay.mesh(),glass.mesh(),leaves.mesh(smooth=True)

