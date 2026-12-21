"""Treno a vapore, armamento e navigazione del Lago, in coordinate Three.js."""
from math import sin, cos, pi, tau
from random import Random
from mathutils import Vector

IRON, COAL, STEEL = 0x273342, 0x18202a, 0x8897a5
RED, BRASS, CREAM = 0xb22d31, 0xe7b259, 0xffefd0
OAK, TEAK, BLUE, GLASS = 0x7d4428, 0xc48143, 0x204572, 0x6799ab
STATIC = (0.,0.)
WINDOW = (9.,0.)


def transport(Part, material, rgb, shade, sleepers, rails, radius, head, water):
    rng = Random(9348)
    train = Part('Espresso', material('Smalto e ottone',.38,.22))
    steamer = Part('Piroscafo',material('Legno verniciato',.43,.08))
    yachts = [Part(name,material(cloth,.63,.03)) for name,cloth in
              [('Regata','Tela avorio e corallo'),('Brezza','Tela crema e blu')]]
    # Ogni elemento è trasformato nel suo riferimento prima di raggruppare i vertici.
    def frame(x=0,y=0,z=0,turn=0):
        c,s = cos(turn),sin(turn)
        return lambda u,h,v: Vector((x+c*u+s*v,y+h,z-s*u+c*v))

    def quad(o,points,color,tag=STATIC):
        p.face(*(p.point(o(*v),rgb(color),tag) for v in points))

    def box(o,x,y,z,w,h,d,color,tag=STATIC,faces=(1,2,3,4,5)):
        ids = [p.point(o(x+w*i*.5,y+h*j,z+d*k*.5), shade(rgb(color),.81+.19*j),tag)
               for j in (0,1) for i,k in ((-1,-1),(-1,1),(1,1),(1,-1))]
        for f in faces:
            corners = ((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7))[f]
            p.face(*(ids[i] for i in corners))

    def rod(o,a,b,r,color,n=6,tag=STATIC,r2=None,cap=True):
        a,b = o(*a),o(*b)
        axis = (b-a).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        lo,hi = [],[]
        for j in range(n):
            angle = j*tau/n
            normal = u*cos(angle)+v*sin(angle)
            tint = shade(rgb(color),.88+.12*normal.y)
            lo.append(p.point(a+normal*r,tint,tag))
            hi.append(p.point(b+normal*(r if r2 is None else r2),tint,tag))
        for j in range(n):
            p.face(lo[j-1],lo[j],hi[j],hi[j-1])
        if cap:
            p.face(*hi)
            p.face(*reversed(lo))

    def arch_roof(o,length,y,width,rise,color,x=0):
        last = None
        for j in range(9):
            a = (j-4)*pi/8
            row = [p.point(o(x+i*length/2,y+rise*cos(a),width*.5*sin(a)),
                           shade(rgb(color),.72+.28*cos(a)),STATIC) for i in (-1,1)]
            if last:
                p.face(last[0],row[0],row[1],last[1])
            last = row
        for side in (-1,1):
            end = [(x+side*length/2,y+rise*cos(a*pi/8),width*.5*sin(a*pi/8)) for a in range(-4,5)]
            quad(o,end[::side],STEEL)

    # La testa del binario resta la quota più alta di Binari. Ringhiere,
    # mensole e segnali vengono saldati alla mesh statica della massicciata.
    p = rails
    for j in range(48):
        angle = tau*j/48
        for side in (-1,1):
            r = radius+side*.07
            o = frame(r*sin(angle),head,r*cos(angle),angle)
            box(o,0,-.021,.011*side,.052,.013,.008,0x8c6b4c)
            for x in (-.016,.016):
                box(o,x,-.018,.016*side,.007,.007,.005,0xe5bc80)
    p = sleepers
    for j in range(96):
        a,b = tau*j/96,tau*(j+1)/96
        if abs(cos((a+b)*.5))<.145 and sin(a)>0:
            continue
        def rail(t,y,r):
            return (r*sin(t),y,r*cos(t))
        # Passerelle sottili sul bordo del ponte, interrotte ai portali.
        for side in (-1,1):
            r = radius+side*.147
            rod(frame(),rail(a,head-.054,r),rail(a,head+.031,r),.005,IRON,4,cap=False)
            rod(frame(),rail(a,head+.031,r),rail(b,head+.031,r),.0055,0xa27d47,4,cap=False)
            if j%4==0:
                o = frame(r*sin(a),head,r*cos(a),a)
                box(o,0,-.081,0,.026,.043,.039,0x9a8671)
                box(o,0,.024,0,.014,.017,.014,BRASS)
        if j in (3,19,30,49,71,88):
            o = frame((radius+.149)*sin(a),head,(radius+.149)*cos(a),a)
            box(o,0,-.055,0,.035,.075,.035,0x978779)
            rod(o,(0,.02,0),(0,.249,0),.009,IRON,6)
            for h in (.06,.124,.188):
                rod(o,(0,h,0),(0,h+.029,0),.0095,CREAM,6,cap=False)
            box(o,0,.21,0,.034,.084,.047,COAL)
            for h,c in ((.233,0xfa4939),(.265,0x64d99b)):
                rod(o,(.022,h,0),(-.022,h,0),.013,c,8)

    # Le carrozze sono disposte lungo le tangenti del cerchio. Un solo oggetto
    # ruota intorno al centro del lago. UV.x identifica asse, biella o vetro.
    p = train
    for car in range(7):
        a = -.123*car
        o = frame(radius*sin(a),head,radius*cos(a),a)
        box(o,0,.072,0,.405,.033,.165,IRON)
        box(o,0,.104,0,.408,.012,.188,RED if car<2 else BRASS)
        if car:
            box(o,.215,.079,0,.052,.018,.046,COAL)
        axles = (-.122,-.019,.084) if not car else (-.121,.121)
        for x in axles:
            # L'esportatore glTF inverte V. Nel vertex shader uv.y torna ad essere x.
            axle = (float(car+1),1.-x)
            rod(o,(x,.048,-.07),(x,.048,.07),.011,COAL,6,cap=False)
            for side in (-1,1):
                def disc(r,z0,z1,tint,n=12):
                    rod(o,(x,.048,side*z0),(x,.048,side*z1),r,tint,n)
                disc(.048,.06,.081,COAL)
                disc(.041,.081,.083,RED if not car else STEEL)
                disc(.034,.083,.084,0x481d26 if not car else IRON)
                for k in range(3 if not car else 2):
                    theta = k*pi/(3 if not car else 2)
                    dx,dy = .036*cos(theta),.036*sin(theta)
                    rod(o,(x-dx,.048-dy,side*.086),(x+dx,.048+dy,side*.086),
                        .0045,BRASS if not car else 0xc7c4b0,4,axle,cap=False)
                disc(.009,.083,.09,BRASS,8)
        if car==0:
            # Locomotiva con caldaia cerchiata, duomo, fischio e fumaiolo svasato.
            rod(o,(-.072,.159,0),(.188,.159,0),.069,IRON,16)
            for x in (-.04,.024,.094,.164):
                rod(o,(x,.159,0),(x+.009,.159,0),.072,BRASS,16,cap=False)
            rod(o,(.188,.159,0),(.201,.159,0),.061,COAL,16)
            rod(o,(.201,.159,0),(.21,.159,0),.033,BRASS,12)
            rod(o,(.21,.159,0),(.214,.159,0),.021,CREAM,12,WINDOW)
            box(o,-.13,.115,0,.141,.164,.177,RED)
            arch_roof(o,.183,.275,.212,.031,0x354455,-.126)
            box(o,-.13,.264,0,.184,.011,.211,BRASS)
            for x in (-.026,.047):
                rod(o,(x,.21,0),(x,.253,0),.026,BRASS if x<0 else RED,10,r2=.021)
                rod(o,(x,.253,0),(x,.261,0),.022,BRASS,10,r2=.011)
            rod(o,(.12,.212,0),(.12,.323,0),.023,COAL,12,r2=.031)
            rod(o,(.12,.309,0),(.12,.335,0),.03,IRON,12,r2=.043)
            rod(o,(.12,.332,0),(.12,.343,0),.044,BRASS,12)
            rod(o,(.12,.343,0),(.12,.345,0),.036,COAL,12)
            for s in (-1,1):
                box(o,-.13,.174,.089*s,.116,.078,.006,BRASS)
                for x in (-.157,-.103):
                    box(o,x,.18,.093*s,.045,.066,.004,0xffac56,WINDOW)
                box(o,.057,.118,s*.082,.285,.008,.01,BRASS)
                rod(o,(-.04,.174,s*.074),(.17,.174,s*.074),.004,BRASS,5)
                rod(o,(.139,.063,s*.08),(.191,.063,s*.08),.023,RED,8)
                # Traslazione circolare della biella solidale alle manovelle.
                box(o,-.019,.042,s*.094,.237,.012,.009,0xf5c071,(8.,0.),range(6))
                for x in axles:
                    rod(o,(x,.048,s*.099),(x,.048,s*.104),.009,STEEL,8,(8.,0.))
                rod(o,(.19,.089,.057*s),(.221,.089,.057*s),.014,COAL,8)
            box(o,.198,.064,0,.022,.035,.19,RED)
            for k in range(-3,4):
                rod(o,(.209,.067,k*.024),(.241,.019,k*.029),.005,RED,4)
        elif car==1:
            box(o,0,.112,0,.374,.108,.174,0x723031)
            box(o,0,.208,0,.388,.013,.184,BRASS)
            for k in range(12):
                x = -.16+.029*k
                box(o,x,.22,0,.031,rng.uniform(.012,.036),.152,COAL if k%2 else IRON)
            for s in (-1,1):
                box(o,0,.134,s*.088,.268,.056,.005,RED)
                box(o,0,.15,s*.092,.078,.025,.004,BRASS)
        else:
            body = 0x28504c if car<6 else 0x942830
            box(o,0,.113,0,.38,.136,.178,body)
            box(o,0,.158,0,.377,.079,.182,0xe2cc9c)
            arch_roof(o,.404,.248,.199,.037,0xd1d7d9)
            for x in (-.15,-.05,.05,.15):
                box(o,x,.284,0,.006,.003,.055,STEEL)
            for s in (-1,1):
                box(o,0,.137,s*.09,.36,.006,.006,BRASS)
                for k in range(6):
                    x = (k-2.5)*.059
                    box(o,x,.169,s*.092,.046,.057,.004,GLASS,WINDOW,(3 if s>0 else 5,))
                    box(o,x,.221,s*.095,.048,.006,.004,BRASS)
                box(o,s*.191,.126,0,.006,.101,.065,COAL)
                if car==6:
                    rod(o,(-.194,.153,s*.064),(-.2,.153,s*.064),.011,0xfa452b,8,WINDOW)
    train.mesh()

    # Scafi a ordinate, prua affilata e insellatura del ponte. +X punta a prua.
    def hull(o,length,width,height,paint,trim):
        sections = [(-.5,.04,.043),(-.468,.59,.026),(-.38,.88,.015),(-.2,.994,.003),
                    (.08,1.,0),(.235,.92,.012),(.38,.63,.043),(.464,.24,.093),(.5,.015,.14)]
        last = None
        for u,w,k in sections:
            x = length*u
            row = []
            for h,b,tint in ((-.36,.26,IRON),(.24,.81,RED),(.78,1.,paint),(.92,1.,trim),(1.,.98,paint)):
                row.append([o(x,(h+k)*height,side*width*.5*b*w) for side in (-1,1)])
            if last:
                for j,color in enumerate((IRON,paint,trim,paint)):
                    for side in (0,1):
                        corners = [last[j][side],row[j][side],row[j+1][side],last[j+1][side]]
                        p.face(*(p.point(v,rgb(color),STATIC) for v in (corners if side else corners[::-1])))
                p.face(*(p.point(v,rgb(TEAK),STATIC) for v in (last[-1]+row[-1][::-1])))
            last = row

    def pennant(o,x,y,l,c):
        for j in range(3):
            def tip(k,side):
                u = k/3
                return p.point(o(x-u*l,y-u*.009+side*l*(1-u)*.27,.006*sin(u*5)),rgb(c),(4.+u,0))
            p.face(tip(j,1),tip(j+1,1),tip(j+1,-1),tip(j,-1))

    p = steamer
    o = frame()
    hull(o,.454,.15,.076,0xfff5dc,RED)
    box(o,-.021,.075,0,.273,.072,.113,CREAM)
    box(o,-.021,.146,0,.3,.012,.14,RED)
    box(o,-.021,.158,0,.298,.006,.136,0xfff2d5)
    box(o,.068,.164,0,.076,.053,.092,CREAM)
    box(o,.068,.217,0,.089,.009,.106,BLUE)
    box(o,.106,.181,0,.004,.026,.076,GLASS,WINDOW)
    for s in (-1,1):
        for k in range(8):
            x = -.132+.032*k
            box(o,x,.095,s*.057,.021,.036,.004,BLUE,WINDOW)
        for k in (-1,1):
            box(o,.068+.017*k,.18,s*.046,.025,.025,.003,GLASS,WINDOW)
        for x in (-.143,-.09,-.028,.019,.106):
            rod(o,(x,.164,.063*s),(x,.192,.063*s),.0025,CREAM,4,cap=False)
        rod(o,(-.145,.192,.063*s),(.107,.192,.063*s),.003,BRASS,5)
        for x in (-.16,.128):
            rod(o,(x,.049,.063*s),(x,.049,.069*s),.008,IRON,8)
        # Due ruote a pale nello stesso oggetto dello scafo. UV.x=1 indica
        # i vertici rotanti e il gioco trasmette solo l'angolo di avanzamento.
        paddle = (1.,0.)
        x,y = -.047,.062
        rod(o,(x,y,.071*s),(x,y,.12*s),.014,BRASS,10,paddle)
        def rim(j,z,r=.069):
            return (x+r*cos(j*tau/12),y+r*sin(j*tau/12),z*s)
        for j in range(12):
            rod(o,rim(j,.11),rim(j+1,.11),.006,RED,5,paddle,cap=False)
            rod(o,rim(j,.078),rim(j+1,.078),.004,RED,4,paddle,cap=False)
            rod(o,(x,y,.109*s),rim(j,.109),.0045,RED,4,paddle,cap=False)
            quad(o,[rim(j,.078,.073),rim(j,.112,.073),rim(j,.112,.052),rim(j,.078,.052)],OAK,paddle)
        for j in range(8):
            quad(o,[rim(k,.076,.079) if z==0 else rim(k,.115,.079)
                    for k,z in [(j*.75,0),((j+1)*.75,0),((j+1)*.75,1),(j*.75,1)]],CREAM)
    rod(o,(-.029,.164,0),(-.041,.281,0),.023,IRON,12,r2=.019)
    rod(o,(-.036,.232,0),(-.038,.251,0),.022,RED,12,cap=False)
    rod(o,(-.041,.274,0),(-.042,.282,0),.024,BRASS,12)
    rod(o,(-.042,.282,0),(-.042,.284,0),.017,COAL,12)
    rod(o,(-.117,.162,0),(-.117,.275,0),.0035,OAK)
    pennant(o,-.117,.262,.064,RED)
    rod(o,(.157,.08,0),(.157,.165,0),.004,OAK)
    rod(o,(.157,.165,0),(.157,.177,0),.008,CREAM,6,WINDOW)
    ferry = steamer.mesh()
    ferry.location = ((330-512)*9/1024,-(798-512)*9/1024,water-.012)
    ferry.rotation_euler.z = -2.86
    ferry.scale = (1.38,)*3

    # Confezione in ferzi. La superficie gonfia si stringe alla testa e
    # lungo lo strallo. L'ampiezza del vento varia dal bordo fissato a quello libero.
    for i,p in enumerate(yachts):
        accent = (0xd94031,0x235f9e)[i]
        hull(o,.342,.114,.049,accent,CREAM)
        box(o,-.021,.05,0,.104,.032,.069,CREAM)
        box(o,-.023,.081,0,.117,.006,.076,OAK)
        for s in (-1,1):
            for x in (-.05,-.015,.02):
                box(o,x,.06,.035*s,.022,.013,.003,BLUE,WINDOW)
            rod(o,(.012,.344,0),(-.044,.051,.05*s),.0014,0xbfb099,4,cap=False)
        rod(o,(.012,.05,0),(.012,.386,0),.0065,TEAK,7,r2=.003)
        rod(o,(.01,.094,0),(-.142,.1,.036),.0035,OAK)
        rod(o,(.012,.365,0),(.162,.057,0),.0016,OAK,4)
        pennant(o,.012,.38,.056,accent)
        for side in (-1,1):
            def panel(u,v):
                width = .156 if side<0 else .139
                x = .012+side*(.006+u*width*(1-v))
                h = .096 if side<0 else .077
                y = h+(.358-h)*v+(.009 if side<0 else -.006)*u*(1-v)
                billow = sin(u*pi)*(.034 if side<0 else .023)*(1-v)
                z = (.038 if side<0 else .012)*u*(1-v)+billow
                return (x,y,z),billow*24
            for j in range(8):
                c = accent if (j==1 or (i==1 and j==2 and side<0)) else (0xfffbed if j%2 else 0xe9e5d7)
                for k in range(6):
                    ids = []
                    for l,m in ((0,0),(1,0),(1,1),(0,1)):
                        if j+m==8 and l==1:
                            continue
                        pos,flex = panel((k+l)/6,(j+m)/8)
                        ids.append(p.point(pos,rgb(c),(2.+flex,0.)))
                    p.face(*ids)
        boat = p.mesh()
        boat.location = [(-.48,.67,water-.012),(-1.35,-1.77,water-.012)][i]
        boat.rotation_euler.z = [-.67,.26][i]

    # Le barche al pontile restano ferme e si possono includere nel livello statico.
    p = Part('Approdi',material('Fasciame e cime',.7))
    moorings = [(345,556,.5,OAK),(370,548,.4,RED),(777,542,.1,TEAK),(777,592,.05,BLUE),
                (627,717,1.3,OAK),(368,852,1.4,BLUE),(307,858,1.5,RED)]
    for px,py,angle,color in moorings:
        o = frame((px-512)*9/1024,water-.012,(py-512)*9/1024,angle)
        hull(o,.228,.085,.037,color,CREAM)
        for x in (-.055,.006,.052):
            box(o,x,.038,0,.017,.007,.071,OAK)
        for s in (-1,1):
            rod(o,(-.089,.046,.026*s),(.074,.05,-.012*s),.0027,CREAM,4)
    p.mesh()
