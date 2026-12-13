import numpy as np, trimesh, xatlas, json, os
SH=os.environ.get('SHEET','/mnt/user-data/uploads/73a746fe-image.jpg'); AL=os.environ.get('ALPHA','/tmp/b3d/sheet_a.png'); OUT=os.environ.get('OUT','/tmp/b3d/tex.jpg'); REUSE=os.environ.get('REUSE')=='1'
from PIL import Image
from scipy import ndimage
H=1.77; T=2048
L=json.load(open('/tmp/b3d/land3.json')); V=json.load(open('/tmp/b3d/views3.json'))
sheet=np.array(Image.open(SH).convert('RGB')).astype(np.float32)
alpha=ndimage.binary_erosion(np.array(Image.open(AL))[:,:,3]>128,iterations=4)
_a0=np.array(Image.open(AL))[:,:,3]>128
DIST,NI=ndimage.distance_transform_edt(~alpha,return_indices=True)
_band=np.ones_like(_a0) if os.environ.get('DESPILL','1')=='1' else (ndimage.distance_transform_edt(_a0)<14)
_g=np.minimum(sheet[:,:,1],np.maximum(sheet[:,:,0],sheet[:,:,2])*1.02); _bg=sheet[:,:,2]>sheet[:,:,0]*0.85
sheet[:,:,1]=np.where(_band&_bg,_g,sheet[:,:,1])
if REUSE:
    m=trimesh.load('/tmp/b3d/dec3.ply',process=False); Zz=np.load('/tmp/b3d/uvmesh3.npz'); vm,idx,uv=Zz['vm'],Zz['idx'],Zz['uv']
else:
    m=trimesh.load('/tmp/b3d/raw3.ply'); m.invert(); m=m.simplify_quadric_decimation(face_count=30000)
    trimesh.smoothing.filter_taubin(m,iterations=5)
    e=np.linalg.norm(m.vertices[m.faces][:,[1,2,0]]-m.vertices[m.faces],axis=2).max(1)
    print('long faces',(e>0.10).sum())
    m.update_faces(e<=0.10); m.remove_unreferenced_vertices()
    parts=m.split(only_watertight=False); m=max(parts,key=lambda q:len(q.faces)) if len(parts)>1 else m
    m.export('/tmp/b3d/dec3.ply')
    vm,idx,uv=xatlas.parametrize(m.vertices,m.faces)
P=m.vertices[vm]; N=m.vertex_normals[vm]
print('uv verts',len(uv))
# view table: (sheet index, theta, centre col in sheet, top, bot)
def ctr(k):
    v=V[str(k)]; return v['pc']+v['sh'] , v['top'], v['bot']
views=[]
# front
views.append((0,0, L['fc']-260+250.5, 340, 1189))
views.append((2,90, L['sc']-260+900.0, L['st'], L['sb']))
v=V['4']; views.append((4,180, v['pc']+v['sh'], v['top'], v['bot']))
v=V['1']; views.append((1,-45, v['pc']+v['sh'], v['top'], v['bot']))
v=V['7']; views.append((7,45, v['pc']-v['sh'], v['top'], v['bot']))
v=V['3']; views.append((3,135, v['pc']+v['sh'], v['top'], v['bot']))
views.append((5,135, 1921.0, 342, 1197))
views.append((6,90, L['sc']-260+2193.0, 341, 1191))
# rasterize UV
pos=np.zeros((T,T,3),np.float32); nrm=np.zeros((T,T,3),np.float32); cov=np.zeros((T,T),bool)
U=uv*(T-1)
for f in idx:
    a,b,c=U[f]; x0,x1=int(np.floor(min(a[0],b[0],c[0]))),int(np.ceil(max(a[0],b[0],c[0]))); y0,y1=int(np.floor(min(a[1],b[1],c[1]))),int(np.ceil(max(a[1],b[1],c[1])))
    xs,ys=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); px=np.stack([xs.ravel(),ys.ravel()],1).astype(float)
    v0=b-a; v1=c-a; d=v0[0]*v1[1]-v1[0]*v0[1]
    if abs(d)<1e-12: continue
    w=px-a; l1=(w[:,0]*v1[1]-v1[0]*w[:,1])/d; l2=(v0[0]*w[:,1]-w[:,0]*v0[1])/d; l0=1-l1-l2
    ok=(l0>=-0.02)&(l1>=-0.02)&(l2>=-0.02)
    if not ok.any(): continue
    px=px[ok].astype(int); l=np.stack([l0[ok],l1[ok],l2[ok]],1)
    pos[px[:,1],px[:,0]]=l@P[f]; nn=l@N[f]; nrm[px[:,1],px[:,0]]=nn/np.linalg.norm(nn,axis=1,keepdims=True); cov[px[:,1],px[:,0]]=True
iy,ix=np.where(cov); p=pos[iy,ix]; n=nrm[iy,ix]; print('texels',len(p))
from trimesh.ray.ray_pyembree import RayMeshIntersector
R=RayMeshIntersector(m)
acc=np.zeros((len(p),3)); wsum=np.zeros(len(p))
allv=[]
for (k,th,cx,top,bot) in views:
    allv.append((k,th,cx,top,bot,1))
    if th not in (0,180): allv.append((k,-th,cx,top,bot,-1))
head=p[:,1]>1.50
SKIP=set(int(x) for x in os.environ.get('SKIP','').split(',') if x)
for (k,th,cx,top,bot,mir) in allv:
    if k in SKIP: continue
    t=np.radians(th); d=np.array([-np.sin(t),0,np.cos(t)])
    nh=n.copy(); low=(p[:,1]<0.12)|(p[:,1]>1.70); nh[low,1]=0; nh/=np.maximum(np.linalg.norm(nh,axis=1,keepdims=True),1e-6)
    c=nh@d
    fz=np.clip((0.50-n[:,2])/0.35,0,1)
    hm=head&(p[:,1]<1.72)
    w=np.where(head,np.clip(c,0,1)**(8 if th==0 else 30)*(0.0 if abs(th) in (45,135) else 1.0)*np.where(hm&(th!=0),fz,1.0),np.clip(c,0,1)**24)
    if abs(th) in (45,135): w=np.where(p[:,1]<0.80,0.0,w)
    w=np.where((p[:,1]<0.80)&(p[:,1]>=0.12),np.clip(c,0,1)**5*(0.0 if abs(th) in (45,135) else 1.0),w)
    legz=(p[:,1]<0.80)&(p[:,1]>=0.12)
    use=np.where(legz,c>0.08,c>0.30)
    if abs(th) in (90,): use&=~(legz&(d[0]*p[:,0]<0))
    if th==0:
        med=(p[:,1]>0.14)&(p[:,1]<0.58)&(n[:,0]*np.sign(p[:,0])<-0.25)
        w=np.where(med,w*0.03,w)
    ori=p[use]+n[use]*0.004
    hit=R.intersects_any(ori,np.repeat(d[None],use.sum(),0))
    s=H/(bot-top); u=p[use,0]*np.cos(t)+p[use,2]*np.sin(t)
    col=cx+mir*u/s; row=top+(H-p[use,1])/s
    ci=np.clip(np.round(col).astype(int),0,sheet.shape[1]-1); ri=np.clip(np.round(row).astype(int),0,sheet.shape[0]-1)
    dd_=DIST[ri,ci]; ri2=NI[0][ri,ci]; ci2=NI[1][ri,ci]
    ww=np.maximum(w[use],1e-6)*(~hit)*np.exp(-dd_/5.0)
    ri,ci=ri2,ci2
    acc[use]+=sheet[ri,ci]*ww[:,None]; wsum[use]+=ww
print('uncovered',(wsum==0).mean())
img=np.zeros((T,T,3),np.float32); has=np.zeros((T,T),bool)
res=acc/np.maximum(wsum,1e-9)[:,None]
from scipy.spatial import cKDTree
good=(wsum>1e-4)&~((p[:,1]>0.04)&(p[:,1]<0.80)&(wsum<0.08))
tr=cKDTree(p[good]); _,nn=tr.query(p[~good],k=6)
res[~good]=res[good][nn].mean(1); wsum[~good]=1
print('filled',(~good).sum())
hand=(np.abs(p[:,0])>0.235)&(p[:,1]<0.90)
res[hand,1]=np.minimum(res[hand,1],np.maximum(res[hand,0],res[hand,2])*1.0)
np.save('/tmp/b3d/dump.npy',np.concatenate([p,n,res,wsum[:,None]],1)) if os.environ.get('DUMP') else None
ok=wsum>0; img[iy[ok],ix[ok]]=res[ok]; has[iy[ok],ix[ok]]=True
# fill holes by nearest
idxn=ndimage.distance_transform_edt(~has,return_distances=False,return_indices=True)
img=img[idxn[0],idxn[1]]
Image.fromarray(img.clip(0,255).astype(np.uint8)).save(OUT,quality=85)
np.savez('/tmp/b3d/uvmesh3.npz',P=P,idx=idx,uv=uv,vm=vm)
d={'v':P.round(4).flatten().tolist(),'f':idx.flatten().tolist(),'uv':uv.round(5).flatten().tolist()}
json.dump(d,open('/tmp/b3d/mesh3.json','w'))
