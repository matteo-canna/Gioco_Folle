"""Edifici del Lago, in coordinate del gioco. Blender 4.5 LTS."""
from math import cos, sin, tau, pi
from random import Random

from mathutils import Vector


def build_village(Part, material, ground, terrain, rgb, shade):
    rng = Random(2471)
    keep = Part('Castello',material('Calcare e ardesia',.83,textured=True))
    village = Part('Villaggio',material('Cotto e intonaco',.85,textured=True))
    mill = Part('Mulino',material('Calce e castagno',.83,textured=True))
    sails = Part('Pale',material('Lino e rovere',.78))
    life = Part('Finestre',material('Vetro e stendardi',.38,.05))
    oak,beam,cream,brass = 0x774632,0x4c3430,0xffedc8,0xe8b660
    slate,lead,brick,red = 0x454667,0x475465,0xaa5641,0xc33637

    def frame(x,y,z,turn=0.):
        c,s = cos(turn),sin(turn)
        def local(a,h,b):
            return Vector((x+c*a+s*b,y+h,z-s*a+c*b))
        return local

    def offset(origin,x,y,z,angle=0.):
        c,s = cos(angle),sin(angle)
        return lambda u,h,v: origin(x+c*u+s*v,y+h,z-s*u+c*v)

    def column(part,o,y0,y1,r0,r1,color,n=12,turn=0.,cap=True,uv=None):
        low,high = [],[]
        for j in range(n):
            angle = turn+tau*j/n
            x,z = sin(angle),cos(angle)
            low.append(part.point(o(x*r0,y0,z*r0),shade(rgb(color),.81),uv))
            high.append(part.point(o(x*r1,y1,z*r1),rgb(color),uv))
        for j in range(n):
            part.face(low[j-1],low[j],high[j],high[j-1])
        if cap:
            part.face(*high)

    def block(part,o,x,y,z,w,h,d,color,faces=(1,2,3,4,5)):
        def layer(v):
            return [o(x+w*a/2,v,z+d*b/2) for a,b in [(-1,-1),(-1,1),(1,1),(1,-1)]]
        part.block(layer(y),layer(y+h),rgb(color),faces)

    def wood(part,a,b,r,color=beam,sides=4):
        axis = (b-a).normalized()
        u = axis.orthogonal().normalized()*r
        v = axis.cross(u)
        low,high = [],[]
        for j in range(sides):
            d = u*cos(tau*j/sides)+v*sin(tau*j/sides)
            low.append(part.point(a+d,shade(rgb(color),.85)))
            high.append(part.point(b+d,rgb(color)))
        for j in range(sides):
            part.face(low[j-1],low[j],high[j],high[j-1])
        part.face(*high)

    def panel(part,o,x,y,z,w,h,c,uv=None):
        part.face(*(part.point(o(x+i*w,y+j*h,z),rgb(c),uv)
                    for i,j in [(-.5,0),(.5,0),(.5,1),(-.5,1)]))

    def arch(part,o,x,y,z,w,h,c,uv=None):
        # Sagoma con arco a tutto sesto. Il bordo scuro simula la profondità
        # della strombatura anche a distanza, senza un foro passante per finestra.
        r = w*.5
        points = [(x-r,y),(x+r,y)]+[(x+r*cos(k*pi/6),y+h-r+r*sin(k*pi/6)) for k in range(7)]
        part.face(*(part.point(o(a,b,z),rgb(c),uv) for a,b in points))

    def window(part,o,x,y,z,w,h,shutters=None,arched=False):
        draw = arch if arched else panel
        draw(part,o,x,y-.007,z,w+.015,h+.016,0x342d32)
        # Una fase per finestra determina quando si accende al tramonto.
        draw(life,o,x,y,z+.003,w,h,rng.choice([0x568395,0x46627b,0x668396]),(rng.random(),.5))
        panel(part,o,x,y,z+.005,.006,h,beam)
        panel(part,o,x,y+h*.54,z+.005,w,.005,beam)
        block(part,o,x,y-.011,z+.006,w+.026,.009,.023,cream,faces=(1,2,3,4))
        if shutters:
            for d in (-1,1):
                panel(part,o,x+d*w*.81,y,z+.003,w*.34,h,shutters)
                panel(part,o,x+d*w*.81,y+h*.17,z+.004,w*.34,.006,beam)

    def streamer(o,y,length,color):
        # Le UV oltre 2 contengono la distanza dall'asta. Il lembo fissato
        # rimane immobile, la punta libera segue il vento.
        last = []
        for j in range(11):
            t = j/10
            row = []
            for k in range(3):
                x = length*(t-.135*(k==1)*t**6)
                h = y+length*(.205*(k-2)-.08*t+.035*t*sin(9*t))
                v = length*.083*t*sin(8*t)
                row.append(life.point(o(x,h,v),rgb(cream if j==1 else color),(2+t,1-k*.5)))
            if last:
                for k in range(2):
                    life.face(last[k],row[k],row[k+1],last[k+1])
            last = row

    def roof(part,o,w,d,y,h,color,hip=.12):
        # Falde sporgenti con colmo, sottogronda in legno e timpani.
        w,d = w*.5,d*.5
        block(part,o,0,y-.018,0,w*2,.021,d*2,beam,faces=range(6))
        left = o(-(1.-hip)*w,y+h,0)
        right = o((1.-hip)*w,y+h,0)
        corners = [o(-w,y,-d),o(-w,y,d),o(w,y,d),o(w,y,-d)]
        for idx,points in enumerate([(corners[0],corners[1],left),(corners[1],corners[2],right,left),
                                    (corners[2],corners[3],right),(corners[3],corners[0],left,right)]):
            part.face(*(part.point(p,shade(rgb(color),.83 if idx%2==0 else 1.)) for p in points))
        wood(part,left,right,.013,color,6)
        for k in (0,1,2,3):
            wood(part,corners[k],left if k<2 else right,.009,color)

    def spire(part,o,y,r,h,paint):
        # Copertura in ardesia a gradoni e pinnacolo d’ottone.
        for j,(u,v,w,q) in enumerate([(0,.13,1.14,.86),(.13,.41,.92,.59),(.41,.69,.65,.31),(.69,1.,.35,.034)]):
            column(part,o,y+u*h,y+v*h,w*r,q*r,paint if j%2==0 else slate,12)
        column(part,o,y+h-.018,y+h+.044,.022,.009,brass,7)

    def turret(o,r,h,pointed=True,paint=0x594978):
        column(keep,o,-.27,.09,r*1.17,r*1.05,0x7d7772)
        column(keep,o,.085,h-.132,r,r*.936,0xb4a494)
        column(keep,o,.088,.121,r*1.08,r*1.03,0xd7bd9a)
        column(keep,o,h-.16,h-.094,r*.97,r*1.13,0x8c817b)
        column(keep,o,h-.094,h-.021,r*1.128,r*1.116,0xb8a691)
        column(keep,o,h-.026,h,r*1.16,r*1.16,0xe0c7a6)
        for j in range(6):
            face = offset(o,0,0,0,tau*(j+.5)/6)
            window(keep,face,0,h-.326,r*.95,r*.31,.119,arched=True)
        if pointed:
            spire(keep,o,h,r*1.14,r*2.7,paint)
        else:
            for j in range(10):
                face = offset(o,0,0,0,j*tau/10)
                block(keep,face,0,h,r*.91,r*.39,.062,.047,0xcebaa0)

    def fortress():
        # Cortina sul colle innevato, in posizione arretrata rispetto alla funivia.
        courtyard = frame(3.564,.796,-3.791,-.18)
        # Il mastio rimane al di sotto del profilo della torre di vetro.
        def o(x,y,z):
            return courtyard(x,y*.77 if y>0 else y,z)
        block(keep,o,0,-.335,0,1.192,.352,.918,0x857a70)
        block(keep,o,0,.012,0,1.19,.033,.914,0xc2b59f)
        for side in (-1,1):
            end = offset(o,side*.508,.0,0,side*pi/2)
            back = offset(o,0,0,-.393,pi)
            for u,width in ([(end,.78),(back,1.01)] if side==1 else [(end,.78)]):
                block(keep,u,0,.042,0,width,.291,.082,0xae9e87)
                block(keep,u,0,.301,0,width,.041,.096,0xcabda4)
                for j in range(9):
                    block(keep,u,width*(j-4)*.105,.34,0,width*.055,.058,.081,0xc4b49f)
            block(keep,o,side*.306,.041,.39,.39,.277,.081,0xb1a28e)
            for j in range(4):
                block(keep,o,side*(.138+.089*j),.318,.39,.053,.051,.081,0xe0c8ab)
            turret(offset(o,side*.503,0,-.388),.129,.56 if side<0 else .76,True)
            turret(offset(o,side*.504,0,.39),.141,.51 if side<0 else .608,side>0)
        # La porta è un vano tridimensionale con arco, inferriata e ponte di accesso.
        for j in range(11):
            def ring(r):
                return [o(r*cos(t),.195+r*sin(t),z)
                        for t,z in [(pi*j/11,.461),(pi*j/11,.33),
                                    (pi*(j+1)/11,.33),(pi*(j+1)/11,.461)]]
            keep.block(ring(.103),ring(.151 if j==5 else .142),rgb(0xdac6a0 if j%2 else 0xc3ac91))
        arch(keep,o,0,.035,.329,.218,.268,0x3f3538)
        for j in range(-3,4):
            wood(keep,o(j*.026,.057,.342),o(j*.026,.278-.004*j*j,.342),.005,0x805945)
        for j in range(7):
            block(keep,o,0,-.18,.474+.042*j,.253,.227-.012*j,.045,0x988976)
        # Ringhiere e fanali ai due lati del ponte d'ingresso.
        for side in (-1,1):
            x = side*.117
            for j in (0,3,6):
                wood(keep,o(x,.041-.012*j,.474+.042*j),o(x,.147-.012*j,.474+.042*j),.008)
            wood(keep,o(x,.147,.474),o(x,.075,.726),.008,oak)
            column(life,offset(o,x,0,.474),.15,.202,.019,.016,0xe9ae63,6,uv=(.08,.5))
        # Grande sala, mastio centrale e torrette angolari.
        hall = offset(o,.02,.042,-.067)
        block(keep,hall,0,0,0,.646,.607,.403,0xc1b29d)
        for k in range(5):
            window(keep,hall,(k-2)*.116,.365,.204,.059,.157,arched=True)
        roof(keep,hall,.704,.46,.61,.215,0x574e6e,.24)
        main = offset(o,-.143,0,-.181)
        turret(main,.189,1.002,True,0x665288)
        turret(offset(o,.216,0,-.218),.115,.895,True,0x4f6080)
        wood(keep,main(0,1.48,0),main(0,1.77,0),.009,brass)
        streamer(main,1.761,.273,red)
        # Punto di guardia presso l'accesso al tunnel, sotto il cavo della funivia.
        gate = frame(3.932,.434,-1.69,.13)
        block(keep,gate,0,-.21,0,.45,.46,.284,0x9d8d85)
        turret(offset(gate,-.131,0,-.148),.139,.78,True)
        turret(offset(gate,.152,0,.116),.106,.509,False)
        arch(keep,gate,-.074,.003,.15,.116,.213,0x403031)
        wood(keep,gate(-.131,1.152,-.148),gate(-.131,1.356,-.148),.007,brass)
        streamer(offset(gate,-.131,0,-.148),1.348,.193,0x4478a3)

    def windmill():
        # Il muro di contenimento sale dalla riva ovest, fuori dalla rotta del battello.
        o = frame(-2.797,.297,.755,1.04)
        column(mill,o,-.34,-.063,.45,.398,0x6a685a,17)
        column(mill,o,-.065,.005,.404,.37,0x93955d,17)
        column(mill,o,.0,.144,.29,.263,0x908274,20)
        column(mill,o,.14,.825,.258,.174,0xf4dcb3,20)
        for h,r in [(.133,.273),(.48,.233),(.796,.205)]:
            column(mill,o,h,h+.026,r,r-.002,beam,20)
        # Ballatoio con saette di legno e parapetto.
        column(mill,o,.459,.492,.296,.298,oak,20)
        for j in range(16):
            side = offset(o,0,0,0,tau*j/16)
            nxt = offset(o,0,0,0,tau*(j+1)/16)
            wood(mill,side(0,.35,.224),side(0,.467,.286),.013,beam)
            wood(mill,side(0,.49,.286),side(0,.60,.286),.009,oak)
            wood(mill,side(0,.6,.286),nxt(0,.6,.286),.01,beam)
        for j in range(5):
            side = offset(o,0,0,0,(j*4+.5)*tau/20)
            window(mill,side,0,.634,.198,.051,.081,arched=True)
            if j:
                window(mill,side,0,.203,.256,.068,.103,0x34716d)
        arch(mill,o,0,.005,.293,.123,.233,beam)
        arch(mill,o,0,.011,.296,.091,.2,oak)
        for k in range(4):
            block(mill,o,0,-.045-.036*k,.325+.037*k,.161,.051,.04,0xbda288)
        for k in range(5):
            r = .249*(1-k/5)**.59
            column(mill,o,.822+k*.055,.88+k*.055,r+.011,.249*(1-(k+1)/5)**.59+.003,
                   0x9e4133 if k%2==0 else 0xb45436,20)
        column(mill,o,1.089,1.161,.031,.011,brass,8)
        wood(mill,o(0,.753,.145),o(0,.753,.393),.047,oak,12)
        # Le vele centinate in lino hanno un unico perno locale nel GLB.
        for j in range(4):
            angle = j*pi/2
            def arm(x,y,z):
                return Vector((x*cos(angle)-y*sin(angle),x*sin(angle)+y*cos(angle),z))
            wood(sails,arm(0,.003,0),arm(0,.636,0),.023,beam)
            wood(sails,arm(.071,.136,.003),arm(.15,.621,.009),.008,oak)
            last = []
            for step in range(12):
                t = step/11
                y = .149+.469*t
                w = .072+.077*t
                row = []
                for i in range(5):
                    u = i/4
                    curve = .019*sin(u*pi)+.013*sin(t*pi)+.011*t*u
                    p = arm(.008+w*u,y,curve)
                    color = 0xffe6be if i not in (0,4) else 0xcda875
                    if step in (1,9,10):
                        color = red
                    row.append(sails.point(p,rgb(color),(u,t)))
                if last:
                    for k in range(4):
                        sails.face(last[k],last[k+1],row[k+1],row[k])
                if step%2==1:
                    wood(sails,arm(-.015,y,.024),arm(w+.021,y,.029),.006,oak)
                last = row
            wood(sails,arm(0,.09,.024),arm(.153,.618,.025),.003,0x99713d)
        def hub(x,h,b):
            return Vector((x,-b,h))
        column(sails,hub,-.07,.043,.071,.074,oak,14)
        column(sails,hub,.043,.077,.075,.05,brass,14)
        column(sails,hub,.077,.095,.037,.021,beam,10)
        blade_object = sails.mesh()
        u,h,v = o(0,.753,.386)
        blade_object.location = u,-v,h
        blade_object.rotation_euler.z = 1.04
        return blade_object

    def home(o,w,d,h,wall,tiles,shutters,variant,inn=False):
        # Pietra a vista, intonaco a calce, davanzali e balconi a sbalzo.
        block(village,o,0,-.117,0,w+.011,.154,d+.012,0x807367)
        block(village,o,0,.033,0,w,h-.033,d,wall)
        for side in (-1,1):
            block(village,o,side*(w*.5-.006),.028,0,.015,h-.026,d+.007,beam)
        block(village,o,0,h*.53,0,w+.013,.012,d+.016,oak)
        block(village,o,0,h-.032,0,w+.021,.018,d+.019,cream)
        roof(village,o,w+.049,d+.044,h,min(.162,d*.43),tiles,.13 if variant%2 else .33)
        front = d/2+.004
        door = -.16*w
        panel(village,o,door,.034,front,.071,min(.133,h*.45),beam)
        panel(village,o,door,.035,front+.004,.055,min(.119,h*.42),shutters)
        count = 3 if w>.327 else 2
        for k in range(count):
            x = w*((k+.5)/count-.5)
            window(village,o,x,h*.625,front,.033,.052,shutters)
            if abs(x-door)>.09:
                window(village,o,x,.071,front,.037,.051,shutters)
            window(village,offset(o,0,0,0,pi),x,h*.63,front,.034,.052)
        for side in [-1,1]:
            end = offset(o,0,0,0,side*pi*.5)
            window(village,end,0,h*.588,w*.5+.005,.039,.061,shutters,True)
        if variant%2==0:
            block(village,o,0,h*.54,front+.024,w*.81,.013,.061,oak,faces=range(6))
            for k in range(6):
                block(village,o,w*(k-2.5)*.148,h*.54,front+.051,.007,.057,.006,beam)
            block(village,o,0,h*.54+.055,front+.051,w*.81,.008,.01,oak)
            for k in range(3):
                block(village,o,w*.081*(k-1),h*.54+.059,front+.054,.021,.014,.017,
                      (0xdb5452,0xf4af56,0xc64833)[k])
        if inn:
            for i in range(7):
                x = (i-3)*w*.116
                a = o(x,h*.513,front+.004)
                b = o(x,h*.513-.041,front+.089)
                r = (o(1,0,0)-o(0,0,0))*w*.058
                color = rgb(0xb64938 if i%2==0 else cream)
                village.face(*(village.point(p,color) for p in (a-r,b-r,b+r,a+r)))
                panel(village,o,x,h*.513-.06,front+.089,w*.116,.019,0xc0503d if i%2==0 else cream)
        if variant%3!=1:
            ch = offset(o,.245*w,h+.26*d,.103*d)
            block(village,ch,0,-.062,0,.041,.161,.048,brick)
            block(village,ch,0,.099,0,.055,.018,.062,0x5d4946)


    def village_square():
        # Esclusi i lotti in corrispondenza di ferrovia, cratere e stazioni.
        lots = [0,1,2,9,10,11,13,14,21,23,27,28,31,33,35,36,37,38,
                39,40,43,44,45,46,47,48,50,51,52,54,56]
        plaster = [0xebc99e,0xe3aa74,0xffe8c1,0xc98d68,0xead6af,0xe0b595]
        tiles = [0x964934,0x507078,0x8c4239,0x425969,0xb76a4b]
        paint = [0x275953,0x466176,0x813e36,0x3c6962]
        for j,idx in enumerate(lots):
            x,z,w,d,a = terrain['houses'][idx][:5]
            w = max(.161,min(.376,w*.91))
            d = max(.158,min(.301,d*.85))
            if idx in (11,13,14):
                z += .127
            if idx in (50,54):
                z += .125
            if idx==27:
                x -= .014
                z -= .072
            if idx==39:
                z -= .062
            if idx==36:
                x -= .091
            y = ground(x,z)
            h = rng.uniform(.194,.289)
            home(frame(x,y,z,a),w,d,h,plaster[j%6],tiles[j%5],paint[j%4],j,idx in (37,45,48,0))
        # Piazza sopra il lago, con portico e campanile di rame invecchiato.
        church = frame(-.44,.271,-2.974,.058)
        home(offset(church,.149,0,0),.318,.245,.35,0xf1dbad,0x8e503d,0x37534c,32)
        bell = offset(church,-.143,0,.027)
        block(village,bell,0,-.071,0,.182,.868,.19,0xe3caa6)
        for y in [.065,.461,.774,.982]:
            block(village,bell,0,y,0,.214,.031,.218,0xffe0b3)
        block(village,bell,0,.797,0,.183,.196,.19,0xae937b)
        for side in range(4):
            g = offset(bell,0,0,0,side*pi/2)
            arch(village,g,0,.831,.096,.105,.126,0x392c2d)
            column(village,offset(g,0,.856,.097),0,.053,.034,.017,brass,8)
        spire(village,bell,1.006,.152,.358,0x4b726d)
        # Locanda con loggiato sul prato a ovest, dietro il mulino.
        hotel = frame(-2.682,.283,-.531,.33)
        block(village,hotel,0,-.18,0,1.03,.674,.465,0xe4c293)
        for y in [.016,.215,.357,.472]:
            block(village,hotel,0,y,0,1.075,.026,.495,0xffe5b3)
        roof(village,hotel,1.131,.532,.501,.184,0x455975,.26)
        for j in range(7):
            x = (j-3)*.143
            arch(village,hotel,x,.023,.237,.109,.181,0x4c3b38)
            window(village,hotel,x,.061,.239,.062,.105,arched=True)
            for y in (.258,.4):
                window(village,hotel,x,y,.237,.055,.063,0x355d59)
                window(village,offset(hotel,0,0,0,pi),x,y,.237,.051,.063)
        for side in (-1,1):
            g = offset(hotel,0,0,0,side*pi/2)
            for j in (-1,0,1):
                window(village,g,j*.141,.242,.519,.061,.099,0x476463,True)
        for k in range(3):
            block(village,hotel,(k-1)*.25,.549,.133,.122,.061,.085,0xe7d2ac)
            roof(village,offset(hotel,(k-1)*.25,0,.133),.141,.111,.612,.048,lead)
            window(village,hotel,(k-1)*.25,.56,.177,.053,.036)

    fortress()
    rotor = windmill()
    village_square()
    return keep.mesh(),village.mesh(),mill.mesh(),rotor,life.mesh()
