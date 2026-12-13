import numpy as np, trimesh, xatlas, json, os
SH=os.environ.get('SHEET','/mnt/user-data/uploads/73a746fe-image.jpg'); AL=os.environ.get('ALPHA','/tmp/b3d/sheet_a.png'); OUT=os.environ.get('OUT','/tmp/b3d/tex.jpg'); REUSE=os.environ.get('REUSE')=='1'
from PIL import Image
from scipy import ndimage
H=1.77; T=1024
L=json.load(open('/tmp/b3d/land2.json')); V=json.load(open('/tmp/b3d/views.json'))
sheet=np.array(Image.open(SH).convert('RGB')).astype(np.float32)
alpha=ndimage.binary_erosion(np.array(Image.open(AL))[:,:,3]>128,iterations=4)
_a0=np.array(Image.open(AL))[:,:,3]>128
_band=np.ones_like(_a0) if os.environ.get('DESPILL','1')=='1' else (ndimage.distance_transform_edt(_a0)<14)
_g=np.minimum(sheet[:,:,1],np.maximum(sheet[:,:,0],sheet[:,:,2])*1.02); sheet[:,:,1]=np.where(_band,_g,sheet[:,:,1])
if REUSE:
    m=trimesh.load('/tmp/b3d/dec2.ply',process=False); Zz=np.load('/tmp/b3d/uvmesh.npz'); vm,idx,uv=Zz['vm'],Zz['idx'],Zz['uv']
else:
    m=trimesh.load('/tmp/b3d/raw2.ply'); m.invert(); m=m.simplify_quadric_decimation(face_count=24000)
    trimesh.smoothing.filter_taubin(m,iterations=5)
    m.export('/tmp/b3d/dec2.ply')
    vm,idx,uv=xatlas.parametrize(m.vertices,m.faces)
P=m.vertices[vm]; N=m.vertex_normals[vm]
print('uv verts',len(uv))
# view table: (sheet index, theta, centre col in sheet, top, bot)
def ctr(k):
    v=V[str(k)]; return v['pc']+v['sh'] , v['top'], v['bot']
views=[]
# front
views.append((0,0, L['fc']-260+250.5, 340, 1188))
views.append((2,90, L['sc']-260+898.5, L['st'], L['sb']))
v=V['4']; views.append((4,180, v['pc']+v['sh'], v['top'], v['bot']))
v=V['1']; views.append((1,-45, v['pc']-v['sh'], v['top'], v['bot']))
v=V['7']; views.append((7,45, v['pc']+v['sh'], v['top'], v['bot']))
v=V['3']; views.append((3,135, v['pc']+v['sh'], v['top'], v['bot']))
views.append((5,135, 1906.0, 343, 1195))
views.append((6,90, L['sc']-260+2193.5, 342, 1191))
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
for (k,th,cx,top,bot,mir) in allv:
    t=np.radians(th); d=np.array([-np.sin(t),0,np.cos(t)])
    c=n@d
    w=np.where(head,np.clip(c,0,1)**30*(0.0 if abs(th) in (45,135) else 1.0),np.clip(c,0,1)**10)
    use=(c>0.05)
    ori=p[use]+n[use]*0.004
    hit=R.intersects_any(ori,np.repeat(d[None],use.sum(),0))
    s=H/(bot-top); u=p[use,0]*np.cos(t)+p[use,2]*np.sin(t)
    col=cx+mir*u/s; row=top+(H-p[use,1])/s
    ci=np.clip(np.round(col).astype(int),0,sheet.shape[1]-1); ri=np.clip(np.round(row).astype(int),0,sheet.shape[0]-1)
    ww=np.maximum(w[use],1e-6)*(~hit)*alpha[ri,ci]
    acc[use]+=sheet[ri,ci]*ww[:,None]; wsum[use]+=ww
print('uncovered',(wsum==0).mean())
img=np.zeros((T,T,3),np.float32); has=np.zeros((T,T),bool)
ok=wsum>0; img[iy[ok],ix[ok]]=acc[ok]/wsum[ok,None]; has[iy[ok],ix[ok]]=True
# fill holes by nearest
idxn=ndimage.distance_transform_edt(~has,return_distances=False,return_indices=True)
img=img[idxn[0],idxn[1]]
Image.fromarray(img.clip(0,255).astype(np.uint8)).save(OUT,quality=85)
np.savez('/tmp/b3d/uvmesh.npz',P=P,idx=idx,uv=uv,vm=vm)
d={'v':P.round(4).flatten().tolist(),'f':idx.flatten().tolist(),'uv':uv.round(5).flatten().tolist()}
json.dump(d,open('/tmp/b3d/mesh.json','w'))
