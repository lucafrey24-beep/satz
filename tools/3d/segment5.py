import numpy as np, trimesh, json
H=1.77
L=json.load(open('/tmp/b3d/land3.json')); F=np.load('/tmp/b3d/F3.npy'); fs=L['s0']; cx=L['fc']; ft=L['ft']
Z=np.load('/tmp/b3d/uvmesh3.npz'); v=Z['P']; F_=Z['idx']; uv=Z['uv']; n=len(v)
m=trimesh.Trimesh(v,F_,process=False)
fh=F.shape[0]
def segs(row):
    d=np.diff(np.concatenate([[0],row.astype(int),[0]])); s=np.where(d==1)[0]; e=np.where(d==-1)[0]; return list(zip(s,e))
ya=L['armpit']+0.06; yc=0.80
# part per vertex: arm / leg / torso / head
part=np.empty(n,object)
armin=((L['armL'][1]-cx)*fs, (L['armR'][0]-cx)*fs)  # inner edges of arms (x)
for i,(x,y,z) in enumerate(v):
    if y>1.50: part[i]='head'; continue
    if y<yc: 
        # below crotch: arm if far out
        part[i]='arm' if (abs(x)>0.17 and y>0.68) else 'leg'; continue
    if y>ya-0.01:
        part[i]='arm' if (x<armin[0]+0.004 or x>armin[1]-0.004) else 'torso'; continue
    r=F[min(fh-1,max(0,int(ft+(H-y)/fs)))]; sg=segs(r)
    px=x/fs+cx; tag='torso'
    for s,e in sg:
        c=((s+e)/2-cx)*fs
        if s-3<=px<=e+3 and abs(c)>0.11*H and (e-s)*fs<0.085*H: tag='arm'
    part[i]=tag
lab=np.array(['neutral']*n,object)
from matplotlib.path import Path
nrm=m.vertex_normals if False else trimesh.Trimesh(v,F_,process=False).vertex_normals
FRONT={'trapez':[(0.055,1.535),(0.07,1.48),(0.17,1.445),(0.19,1.46),(0.11,1.51),(0.06,1.55)],
 'brust':[(0,1.45),(0.10,1.46),(0.165,1.43),(0.18,1.38),(0.175,1.30),(0.16,1.25),(0.12,1.21),(0.05,1.20),(0,1.21)],
 'bauch':[(0,1.205),(0.05,1.195),(0.12,1.205),(0.15,1.15),(0.155,1.03),(0.12,0.975),(0,0.965)]}
BACK={'trapez':[(0,1.57),(0.06,1.555),(0.11,1.49),(0.185,1.455),(0.16,1.41),(0.09,1.35),(0.04,1.25),(0,1.205)],
 'lrs':[(0,1.205),(0.035,1.21),(0.05,1.10),(0.085,1.03),(0.10,0.975),(0,0.965)],
 'ruecken':[(0.035,1.21),(0.04,1.25),(0.09,1.35),(0.16,1.41),(0.20,1.39),(0.20,1.28),(0.18,1.18),(0.15,1.08),(0.10,1.0),(0.085,1.03),(0.05,1.10)],
 'gluteus':[(0,0.975),(0.155,0.975),(0.185,0.90),(0.18,0.82),(0.13,0.775),(0.03,0.785),(0,0.80)]}
FP={k:Path(v_) for k,v_ in FRONT.items()}; BP={k:Path(v_) for k,v_ in BACK.items()}
ax_=np.abs(v[:,0]); pts=np.stack([ax_,v[:,1]],1)
def poly(P,order):
    out=np.array([None]*n,object)
    for k in order[::-1]:
        out[P[k].contains_points(pts)]=k
    return out
fr=poly(FP,['trapez','brust','bauch']); bk=poly(BP,['trapez','lrs','ruecken','gluteus'])
# arm axis per height bin
armm=(part=='arm')|((part=='torso')&(ax_>0.175)&(v[:,1]>1.27))
part=np.where(armm,'arm',part)
def binmed(mask,key):
    idx=np.where(mask)[0]; b=np.round(v[idx,1]/0.02).astype(int); out={}
    for bb in np.unique(b): out[bb]=np.median(v[idx[b==bb],key])
    return out
axz={sd:binmed(armm&(np.sign(v[:,0])==sd),2) for sd in (1,-1)}
axx={sd:binmed(armm&(np.sign(v[:,0])==sd),0) for sd in (1,-1)}
legm=(part=='leg')
lgz={sd:binmed(legm&(np.sign(v[:,0])==sd),2) for sd in (1,-1)}
lgx={sd:binmed(legm&(np.sign(v[:,0])==sd),0) for sd in (1,-1)}
import colorsys
from PIL import Image
T=np.array(Image.open('/tmp/b3d/texc3.jpg').convert('RGB')).astype(float)/255
tx=np.clip((uv[:,0]*2047).round().astype(int),0,2047); ty=np.clip((uv[:,1]*2047).round().astype(int),0,2047)
col=T[ty,tx]
hsv=np.array([colorsys.rgb_to_hsv(*c) for c in col]); hue=hsv[:,0]*360; sat=hsv[:,1]; val=hsv[:,2]
def cname(h,s_,v_):
    if s_<0.30 or v_<0.25: return 'none'
    if h<15 or h>=345: return 'red'
    if h<38: return 'orange'
    if h<70: return 'yellow'
    if h<160: return 'green'
    if h<205: return 'cyan'
    if h<245: return 'blue'
    if h<285: return 'violet'
    return 'magenta'
cn=[cname(hue[i],sat[i],val[i]) for i in range(n)]
for i in range(n):
    x,y,z=v[i]; p=part[i]; sd=1 if x>=0 else -1; bb=int(round(y/0.02)); c=cn[i]
    if c=='none' and not (p=='leg' and 0.55<y<0.8) and not (p=='arm' and 0.885<y<1.27): continue
    if p=='arm':
        dz=z-axz[sd].get(bb,0); dl=(x-axx[sd].get(bb,x))*sd
        a=np.degrees(np.arctan2(dl,dz))
        if y>1.20 and (c=='orange' or (y>1.30 and c=='red')):
            if -70<=a<40: lab[i]='schultern'
            elif 40<=a<130: lab[i]='delt_seite'
            else: lab[i]='delt_hinten'
        elif c=='green' and y>1.2: lab[i]='ruecken'
        elif 1.08<y<=1.30:
            lab[i]='bizeps' if (c=='yellow' or (-100<a<70 and c not in('violet','magenta'))) else 'trizeps'
        elif 0.885<y<=1.08: lab[i]='unterarme'
    elif p=='leg':
        if c=='blue': lab[i]='quads'
        elif y>0.45 and (c=='yellow' or (c=='orange' and z<lgz[sd].get(bb,0))): lab[i]='hamstrings'
        elif c=='red' and y>0.72 and z<lgz[sd].get(bb,0)+0.02: lab[i]='gluteus'
        elif y>0.55 and y<0.80 and c!='blue':
            dl=(x-lgx[sd].get(bb,x))*sd; dz=z-lgz[sd].get(bb,0); a=np.degrees(np.arctan2(dl,dz))
            if -130<a<-30: lab[i]='adduktoren'
        elif c=='green' and y<0.5: lab[i]='waden'
    elif p in('torso','head'):
        nz=nrm[i,2]
        if c=='red':
            if y>1.2 and y<1.48 and nz>-0.2: lab[i]='brust'
            elif y<1.0: lab[i]='gluteus'
        elif c in('cyan',) : lab[i]='bauch'
        elif c=='green' and nz<0.3: lab[i]='ruecken'
        elif c=='green': lab[i]='bauch'
        elif c in('violet','blue'):
            if y>1.15: lab[i]='trapez'
            else: lab[i]='bauch' if nz>0 else 'ruecken'
        elif c=='orange':
            if y<1.2 and nz<0.2: lab[i]='lrs'
            elif y>1.3: lab[i]='schultern' if nz>0.3 else ('delt_hinten' if nz<-0.3 else 'delt_seite')
        elif c=='magenta': lab[i]='bauch'
# smooth labels over mesh neighbours
from collections import Counter
mm=trimesh.Trimesh(v,F_,process=True); key=np.round(v,5); _,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.ravel()
nbm=mm.vertex_neighbors; mk=np.round(mm.vertices,5); _,inv2=np.unique(mk,axis=0,return_inverse=True); inv2=inv2.ravel()
rep={}
for i,g in enumerate(inv2): rep[g]=i
nb=[[ j2 for j in nbm[rep[inv[i]]] for j2 in [j] ] for i in range(n)]
map_m_to_v={}
for i in range(n): map_m_to_v.setdefault(rep[inv[i]],i)
nb=[[map_m_to_v[j] for j in nbm[rep[inv[i]]]] for i in range(n)]
for it in range(6):
    new=lab.copy()
    for i in range(n):
        c=Counter(lab[j] for j in nb[i]); c[lab[i]]+=1; new[i]=c.most_common(1)[0][0]
    lab=new
# face labels by majority
fl=lab[F_]
from collections import Counter
flab=np.array([Counter(r).most_common(1)[0][0] for r in fl],object)
names=sorted(set(flab)); print(Counter(flab))
order=np.argsort(np.array([names.index(x) for x in flab]),kind='stable')
faces=F_[order]; flab=flab[order]
groups=[]; 
for nm in names:
    ix=np.where(flab==nm)[0]; groups.append([nm,int(ix[0]*3),int(len(ix)*3)])
# quantize
lo=v.min(0); hi=v.max(0); q=np.round((v-lo)/(hi-lo)*65535).astype('<u2')
vn=m.vertex_normals
import struct
meta={'n':n,'lo':lo.round(5).tolist(),'hi':hi.round(5).tolist(),'groups':groups,'faces':len(faces)}
mj=json.dumps(meta).encode(); mj+=b' '*((4-len(mj)%4)%4)
quv=np.round(uv*65535).astype('<u2')
blob=struct.pack('<4sI',b'SATZ',len(mj))+mj+q.tobytes()+quv.tobytes()+faces.astype('<u2').tobytes()
open('/tmp/b3d/body.bin','wb').write(blob); print('bin bytes',len(blob),'verts',n)
# preview json with colors
pal={'neutral':(.8,.8,.8)}; import colorsys
for k,nm in enumerate([x for x in names if x!='neutral']): pal[nm]=colorsys.hsv_to_rgb(k/ (len(names)-1),0.65,0.95)
vc=np.zeros((n,3)); 
for nm in names: 
    for f in faces[flab==nm]: vc[f]=pal[nm]
json.dump({'v':v.round(4).flatten().tolist(),'f':faces.flatten().tolist(),'uv':uv.round(5).flatten().tolist(),'groups':groups},open('/tmp/b3d/mesh.json','w'))
