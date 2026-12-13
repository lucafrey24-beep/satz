import numpy as np, trimesh
from PIL import Image
from scipy import ndimage
from skimage import measure
H=1.77
def mask(n):
    a=ndimage.gaussian_filter(np.array(Image.open(f'/tmp/b3d/{n}_a.png'))[:,:,3].astype(float),2.0)>128
    a=ndimage.binary_opening(a,iterations=1)
    lab,k=ndimage.label(a); sz=ndimage.sum(a,lab,range(1,k+1)); a=lab==(np.argmax(sz)+1)
    a=ndimage.binary_fill_holes(a)
    ys,xs=np.where(a); a=a[ys.min():ys.max()+1]
    return a
F=mask('vorne'); S=mask('seite')
print('front',F.shape,'side',S.shape)
def segs(row):
    d=np.diff(np.concatenate([[0],row.astype(int),[0]])); s=np.where(d==1)[0]; e=np.where(d==-1)[0]; return list(zip(s,e))
# axis: front center from torso rows (mean of mask at chest height)
fh=F.shape[0]; fs=H/fh
cols=np.where(F[int(fh*0.3)])[0]; cx=(cols.min()+cols.max())/2
sh=S.shape[0]; ss=H/sh
scol=np.where(S[int(sh*0.3)])[0]; szc=(scol.min()+scol.max())/2
# armpit: topmost front row (upper half) with 3 segments, where middle is torso
ap=None
for r in range(int(fh*0.15),int(fh*0.45)):
    sg=segs(F[r])
    if len(sg)>=3: ap=r; break
apsg=segs(F[ap]); armL=apsg[0]; armR=apsg[-1]
print('armpit row',ap,armL,armR)
vox=0.004
nx,ny,nz=int(0.9/vox),int((H+0.04)/vox),int(0.5/vox)
X=(np.arange(nx)-nx/2)*vox; Z=(np.arange(nz)-nz/2)*vox
field=np.full((nx,ny,nz),-1.0,np.float32)
p=2.0
XX,ZZ=np.meshgrid(X,Z,indexing='ij')
crotch=None
for j in range(ny):
    y=(j*vox)-0.02
    if y<0 or y>=H: continue
    fr=F[min(fh-1,int((H-y)/fs))]; sr=S[min(sh-1,int((H-y)/ss))]
    fsg=segs(fr); ssg=segs(sr)
    ri=min(fh-1,int((H-y)/fs))
    if ri<ap and len(fsg)==1 and fsg[0][1]-fsg[0][0]>(armR[0]-armL[1])*1.15:
        s0,e0=fsg[0]
        # arms continue straight up from armpit, torso is the part between
        fsg=[(max(s0,armL[0]),armL[1]+3),(armL[1]-2,armR[0]+2),(armR[0]-3,min(e0,armR[1]))]
        fsg=[t for t in fsg if t[1]>t[0]+2]
    if not fsg or not ssg: continue
    z0=min(s for s,e in ssg); z1=max(e for s,e in ssg)
    # main body depth: widest side segment
    zs=[((s-szc)*ss,(e-szc)*ss) for s,e in ssg]
    zc_all=None
    acc=np.full_like(XX,-1.0)
    for s,e in fsg:
        x0=(s-cx)*fs; x1=(e-cx)*fs; xc=(x0+x1)/2; a=(x1-x0)/2
        arm = abs(xc)>0.11*H and a*2<0.085*H
        if arm:
            # depth like width, centered on side body center
            big=max(zs,key=lambda t:t[1]-t[0]); zc=(big[0]+big[1])/2; b=a*1.0
        else:
            big=max(zs,key=lambda t:t[1]-t[0]); zc=(big[0]+big[1])/2; b=(big[1]-big[0])/2
        pp=2.0 if arm else p
        r=(np.abs(XX-xc)/max(a,1e-4))**pp+(np.abs(ZZ-zc)/max(b,1e-4))**pp
        acc=np.maximum(acc,np.clip(1-r,-1,1))
    field[:,j,:]=acc
# recenter z so body centered: shift handled by mesh centering later
field=ndimage.gaussian_filter(field,(2.2,3.5,2.2))
v,f,n,_=measure.marching_cubes(field,0.0,spacing=(vox,vox,vox))
m=trimesh.Trimesh(v,f)
m.apply_translation([-nx/2*vox,-0.02,-nz/2*vox])
trimesh.smoothing.filter_taubin(m,iterations=15)
print('raw faces',len(m.faces))
m.export('/tmp/b3d/raw.ply')
# landmarks for segmentation
crow=None
for r in range(ap+50,fh):
    sg=[t for t in segs(F[r]) if not (abs(((t[0]+t[1])/2-cx)*fs)>0.11*H and (t[1]-t[0])*fs<0.085*H)]
    if len(sg)>=2: crow=r; break
import json
json.dump({'armpit':H-ap*fs,'crotch':H-crow*fs,'cx':float(cx),'fs':fs,'armL':[int(armL[0]),int(armL[1])],'armR':[int(armR[0]),int(armR[1])],'ap':ap},open('/tmp/b3d/land.json','w'))
np.save('/tmp/b3d/F.npy',F)
print(open('/tmp/b3d/land.json').read())
