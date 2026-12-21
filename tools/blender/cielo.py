"""Arcipelago sospeso, geodi e drago delle Alpi."""
from math import sin,cos,tau,pi
from mathutils import Vector

def sky(Part,material,rgb,shade):
    def spindle(a,b,r,s,color,n=7):
        a,b=Vector(a),Vector(b)
        w=(b-a).normalized()
        u=w.orthogonal().normalized()
        v=w.cross(u)
        rings=[]
        for point,size in [(a,r),(b,s)]:
            rings.append([p.point(point+size*(u*cos(tau*j/n)+v*sin(tau*j/n)),shade(rgb(color),.72+.28*cos(j*2.3)),(tag,0)) for j in range(n)])
        l,h=rings
        for j in range(n):p.face(l[j-1],l[j],h[j],h[j-1])
        p.face(*h)
        p.face(*l[::-1])
    p=Part('Arcipelago',material('Basalto sospeso',.84))
    for tag,(x,z,y) in enumerate([(8.6,-9.6,-.58),(12.4,8.5,.36),(-3.6,-15.8,-1.7),(-7.2,10.6,.39),(-11.9,-6.8,-.52),(6.8,-13.6,-1.36),(-10.1,5.6,.7),(12.3,4.7,-1.94),(-6.65,-11.7,.1),(5.4,13.2,-1.5)]):
        spindle((x+.21,y-3.32,z),(x,y,z),.065,1.52,0x524659,13)
        spindle((x,y-.22,z),(x,y+.32,z),1.53,1.29,0x74974d,14)
        for k in range(17):
            a=k*tau/17
            u,v=1.28*cos(a),1.28*sin(a)
            h=1.36+.84*sin(k*7.9+tag)
            spindle((x+u*.72,y-h,z+v*.72),(x+u,y+.09,z+v),.06,.39,[0x64516a,0x433d56,0x85736f][k%3],5)
            spindle((x+u,y+.05,z+v),(x+u,y+.24,z+v),.41,.29,0x92ad50 if k%2 else 0x527542)
            if k%3==0:
                spindle((x+u,y+.23,z+v),(x+u*1.17,y-.63*h,z+v*1.17),.115,.012,0x476039,5)
    p.mesh()
    p=Part('Geodi',material('Prismi',.18,.19))
    for i in range(4):
        a=i*pi/2
        for j in (-7,-3,3,6):
            tag=(j+7+2*i)%5
            x,z=j*cos(a)+7*sin(a),7*cos(a)-j*sin(a)
            for k in range(5):
                d=k*2.4
                u,v=cos(d)*(.19 if k else 0),sin(d)*(.19 if k else 0)
                h=.81-.103*k+.063*sin(i+j+k)
                c=[0x43cdff,0xff55ac,0xffad43,0xae87ff,0x32e5a0][tag]
                mid=(x+u*1.5,h*.76,z+v*1.5)
                spindle((x+u,-.06,z+v),mid,.124,.136,c,6)
                spindle(mid,(x+u*1.7,h,z+v*1.7),.136,.002,c,6)
    p.mesh()
    p=Part('Drago',material('Scaglie di ossidiana',.44,.15))
    tag=0
    ink,bronze=0x29354a,0xcb8853
    spine=[(-1.63,.02,.008),(-1.31,-.17,.041),(-.81,-.23,.085),(-.35,-.06,.16),(.03,0,.225),(.29,.06,.142),(.47,.243,.095),(.66,.27,.15),(.8,.23,.087),(.94,.21,.057)]
    for (z,y,r),(b,h,s) in zip(spine,spine[1:]):
        spindle((0,y,z),(0,h,b),r,s,ink,10)
        spindle((0,y-r*.79,z),(0,h-s*.79,b),r*.3,s*.3,bronze)
        if z<.6:spindle((0,y+r*.79,z),(0,y+r*1.68,z-r*.65),r*.34,.002,bronze)
    for sign in (-1,1):
        tag=0
        spindle((.08*sign,.323,.63),(.177*sign,.49,.35),.052,.003,bronze)
        spindle((.106*sign,.292,.72),(.128*sign,.299,.756),.028,.009,0xffc936)
        for z in (-.23,.21):
            ankle=(.19*sign,-.254,z-.12)
            spindle((.09*sign,0,z),ankle,.091,.043,ink)
            for k in (-1,0,1):spindle(ankle,(sign*.18+.034*k,-.316,z-.24),.023,.002,bronze)
        tag=1
        wrist=(sign*.91,.26,.38)
        ends=[(.09,.083,.19),(.5,.2,.13),(1.71,.045,.18),(1.48,0,-.35),(1.14,-.024,-.69),(.64,-.03,-.77),(.09,0,-.31),(.09,.083,.19)]
        for k,(x,y,z) in enumerate(ends[:-1]):
            u,h,v=ends[k+1]
            start=(x*sign,y,z)
            spindle(wrist,start,.037 if k<2 else .021,.008,ink)
            if not k:continue
            mid=((u+x)*sign*.43,(h+y)*.5-.078,(v+z)*.41+.042)
            for left,right in [(start,mid),(mid,(u*sign,h,v))]:
                p.face(*(p.point(q,rgb(0x743c57 if k%2 else 0x603452),(1,0)) for q in (wrist,left,right)))
        spindle((sign*.09,.083,.19),(sign*.5,.2,.13),.06,.042,ink)
    dragon=p.mesh()
    dragon.location=(-2,3,3.54)
