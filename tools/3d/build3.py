import numpy as np, json, trimesh
from PIL import Image
from scipy import ndimage
from skimage import measure
H=1.77; vox=0.004
import os; CARVE=os.environ.get("CARVE")=="1"
A=np.array(Image.open('/tmp/b3d/sheetc_a.png'))[:,:,3]>128
A=ndimage.gaussian_filter(A.astype(float),1.5)>0.5
A=np.pad(A,((0,0),(300,300)))
info=[(340,1181,250.5),(341,1182,602.0),(342,1184,900.0),(343,1187,1196.0),(343,1180,1552.0),(342,1189,1905.0),(341,1183,2193.0),(341,1184,2496.0)]
def vmask(k):
    top,ped,pc=info[k]; m=A[:, int(pc+300-260):int(pc+300+260)].copy()
    m[ped:]=m[ped-1]  # extend feet down, drop pedestal
    m[ped+9:]=False
    lab,n=ndimage.label(m); sz=ndimage.sum(m,lab,range(1,n+1)); m=lab==(np.argmax(sz)+1)
    return m, top, ped+8, 260.0  # mask, top row, bottom row (y=0), centre col in mask
def segs(row):
    d=np.diff(np.concatenate([[0],row.astype(int),[0]])); s=np.where(d==1)[0]; e=np.where(d==-1)[0]; return list(zip(s,e))
F,ft,fb,fc=vmask(0); S,st,sb,sc=vmask(2)
s0=H/(fb-ft); s2=H/(sb-st)
# front centre from chest symmetry
r=F[int(ft+0.3*(fb-ft))]; cols=np.where(r)[0]; fc=(cols.min()+cols.max())/2
r=S[int(st+0.3*(sb-st))]; cols=np.where(r)[0]; sc=(cols.min()+cols.max())/2
def row_of(top,bot,y): return int(round(top+(H-y)/H*(bot-top)))
# armpit row
ap=None
for rr in range(int(ft+0.15*(fb-ft)),int(ft+0.45*(fb-ft))):
    if len(segs(F[rr]))>=3: ap=rr; break
ap=ap+30
apsg=segs(F[ap]); armL=apsg[0]; armR=apsg[-1]
print('ap',ap,apsg)
nx,ny,nz=int(0.9/vox),int((H+0.04)/vox),int(0.5/vox)
X=(np.arange(nx)-nx/2)*vox; Y=np.arange(ny)*vox-0.02; Z=(np.arange(nz)-nz/2)*vox
XX,ZZ=np.meshgrid(X,Z,indexing='ij')
field=np.full((nx,ny,nz),-1.0,np.float32)
armf=np.full((nx,ny,nz),-1.0,np.float32)
for j in range(ny):
    y=Y[j]
    if y<0 or y>=H: continue
    ri=row_of(ft,fb,y); fsg=segs(F[ri]); ssg=segs(S[row_of(st,sb,y)])
    if not fsg or not ssg: continue
    if ri<ap:
        spans=[(armL[0]-8,armL[1]+3),(armL[1]-2,armR[0]+2),(armR[0]-3,armR[1]+8)]
        new=[]
        for a0,e0 in fsg:
            for p0,p1 in spans:
                q0,q1=max(a0,p0),min(e0,p1)
                if q1>q0+2: new.append((q0,q1))
        fsg=new
    zs=[((a-sc)*s2,(b-sc)*s2) for a,b in ssg]; big=max(zs,key=lambda t:t[1]-t[0]); zc=(big[0]+big[1])/2; bz=(big[1]-big[0])/2
    acc=np.full_like(XX,-1.0); acca=np.full_like(XX,-1.0)
    for a,b in fsg:
        x0=(a-fc)*s0; x1=(b-fc)*s0; xc=(x0+x1)/2; ha=(x1-x0)/2
        arm=abs(xc)>0.11*H and ha*2<0.085*H
        bb=ha if arm else bz
        rr=(np.abs(XX-xc)/max(ha,1e-4))**2+(np.abs(ZZ-zc)/max(bb,1e-4))**2
        if arm: acca=np.maximum(acca,np.clip(1-rr,-1,1))
        else: acc=np.maximum(acc,np.clip(1-rr,-1,1))
    field[:,j,:]=acc; armf[:,j,:]=acca
base=field.copy()
# carve with all views (signed distance of dilated silhouettes)
views={}
def sdf(m):
    d_in=ndimage.distance_transform_edt(m); d_out=ndimage.distance_transform_edt(~m); return d_in-d_out
cands={1:[45,-45,135,-135],3:[45,-45,135,-135],5:[45,-45,135,-135],7:[45,-45,135,-135],4:[180],6:[90,-90],0:[0],2:[90,-90]}
occ=ndimage.gaussian_filter(np.maximum(base,armf),(2,3,2))>0
YY=None
for k,ths in cands.items():
    m,top,bot,cc=vmask(k); s=H/(bot-top); D=sdf(m)
    best=None
    for th in ths:
        t=np.radians(th); u=XX*np.cos(t)+ZZ*np.sin(t)
        for sh in range(-16,17,2):
            inter=uni=0
            for j in range(0,ny,6):
                y=Y[j]
                if y<0.1 or y>H: continue
                row=row_of(top,bot,y); o=occ[:,j,:]
                if not o.any(): continue
                cols=np.clip(np.round(cc+sh+u[o]/s).astype(int),0,519)
                pv=np.zeros(520,bool); pv[cols]=True; pv=ndimage.binary_dilation(pv,iterations=2)
                inter+=(pv&m[row]).sum(); uni+=(pv|m[row]).sum()
            sc_=inter/uni
            if best is None or sc_>best[0]: best=(sc_,th,sh)
    print(k,best); views[k]=dict(th=best[1],sh=best[2],top=top,bot=bot,cc=cc,pc=info[k][2],iou=best[0])
    if k in (0,2) or not CARVE: continue
    t=np.radians(best[1]); u=XX*np.cos(t)+ZZ*np.sin(t)
    for j in range(ny):
        y=Y[j]
        if y<0.06 or y>=H: continue
        row=row_of(top,bot,y); cols=np.clip(np.round(cc+best[2]+u/s).astype(int),0,519)
        val=np.clip((D[row][cols]+3.5)*s/0.02,-1,1)   # 2.5px tolerance
        field[:,j,:]=np.minimum(field[:,j,:],val)
json.dump({str(k):{kk:(float(vv) if not isinstance(vv,int) else vv) for kk,vv in v.items()} for k,v in views.items()},open('/tmp/b3d/views3.json','w'))
json.dump({'sc':float(sc),'s2':s2,'st':st,'sb':sb,'armpit':float(H-(ap-ft)*s0),'fc':float(fc),'s0':s0,'ft':ft,'fb':fb,'armL':[int(armL[0]),int(armL[1])],'armR':[int(armR[0]),int(armR[1])]},open('/tmp/b3d/land3.json','w'))
np.save('/tmp/b3d/F3.npy',F)
fu=np.maximum(field,armf)
fa=ndimage.gaussian_filter(fu,(2.0,3.0,2.0)); fb=ndimage.gaussian_filter(fu,(1.3,1.3,1.3))
t=np.clip((Y-0.10)/0.06,0,1)[None,:,None]
field=fb*(1-t)+fa*t
v,f,n,_=measure.marching_cubes(field,0.0,spacing=(vox,vox,vox))
m=trimesh.Trimesh(v,f); m.apply_translation([-nx/2*vox,-0.02,-nz/2*vox]); trimesh.smoothing.filter_taubin(m,iterations=15)
m.export('/tmp/b3d/raw3.ply'); print('faces',len(m.faces),m.bounds.round(3).tolist())
