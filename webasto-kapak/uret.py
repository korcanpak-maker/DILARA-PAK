# OpenSCAD dosyasinin aynisi; STL uretmek icin manifold3d ile
import math, numpy as np, trimesh
from manifold3d import Manifold

delik_cap=80; boru_cap=75; boru_bosluk=1.5; flans_cap=110; flans_kal=4
merkez_boy=6; merkez_bosluk=0.4; vida_n=4; vida_cap=4.5; vida_kafa=8.5; vida_pcd=96
kapak_cap=96; kapak_kal=3; tapa_boy=8; tapa_bosluk=0.3; tapa_cidar=2.4; kulak=22
ic=boru_cap+boru_bosluk; md=delik_cap-merkez_bosluk
cyl=lambda d,h,d2=None: Manifold.cylinder(h, d/2, (d2 if d2 else d)/2, 160)
def halka():
    m=cyl(flans_cap,flans_kal)+cyl(md,merkez_boy).translate((0,0,flans_kal))
    m-=cyl(ic,50).translate((0,0,-1))
    m-=cyl(ic+2,1,ic).translate((0,0,-0.01))
    for i in range(vida_n):
        a=math.radians(i*360/vida_n+45); x,y=vida_pcd/2*math.cos(a),vida_pcd/2*math.sin(a)
        m-=cyl(vida_cap,20).translate((x,y,-1))
        m-=cyl(vida_kafa,(vida_kafa-vida_cap)/2,vida_cap).translate((x,y,-0.01))
    return m
def kapak():
    td=ic-tapa_bosluk
    m=cyl(kapak_cap,kapak_kal)
    a=Manifold.cube((1,kulak,kapak_kal)).translate((kapak_cap/2-6,-kulak/2,0))
    b=Manifold.cube((1,kulak-8,kapak_kal)).translate((kapak_cap/2+8,-kulak/2+4,0))
    m+=Manifold.batch_hull([a,b])
    t=cyl(td,tapa_boy-1)+cyl(td,1,td-1.6).translate((0,0,tapa_boy-1))
    for i in range(8):
        ang=math.radians(i*45); r=td/2-0.3
        t+=cyl(1.6,tapa_boy-3.5).translate((r*math.cos(ang),r*math.sin(ang),1.5))
    t-=cyl(td-2*tapa_cidar,tapa_boy+2).translate((0,0,-1))
    rib=Manifold.cube((td,2,4)).translate((-td/2,-1,0))
    ribs=(rib+rib.rotate((0,0,90)))^cyl(td-1,4)
    m+=(t+ribs).translate((0,0,kapak_kal))
    return m
def stl(m,fn):
    me=m.to_mesh(); t=trimesh.Trimesh(me.vert_properties[:,:3],me.tri_verts)
    t.export(fn); print(fn,'watertight',t.is_watertight,'hacim cm3',round(t.volume/1000,1),'boyut',np.round(t.extents,1))
    return t
h=stl(halka(),'parca1_halka.stl'); k=stl(kapak(),'parca2_kapak.stl')
# onizleme
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection
fig=plt.figure(figsize=(12,6))
for i,(t,ttl) in enumerate([(h,'Parca 1 - Flansli halka (boru gecer)'),(k,'Parca 2 - Kor kapak (halkaya takilir)')]):
    ax=fig.add_subplot(1,2,i+1,projection='3d')
    ax.add_collection3d(Poly3DCollection(t.vertices[t.faces],facecolors='#4a90d9',edgecolor='none',alpha=1,shade=True,lightsource=matplotlib.colors.LightSource(45,45)))
    ax.set_xlim(-60,60);ax.set_ylim(-60,60);ax.set_zlim(-20,40);ax.set_box_aspect((1,1,0.5));ax.view_init(35,-60);ax.set_title(ttl);ax.axis('off')
plt.tight_layout();plt.savefig('onizleme.png',dpi=110)
