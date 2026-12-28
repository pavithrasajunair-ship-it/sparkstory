import pretty_midi as pm, numpy as np, random, subprocess, sys, os
from scipy.signal import fftconvolve
SF='/usr/share/sounds/sf2/TimGM6mb.sf2'
SR=32000
SCALES={'maj':[0,2,4,5,7,9,11],'min':[0,2,3,5,7,8,10],'dor':[0,2,3,5,7,9,10],'lyd':[0,2,4,6,7,9,11],'pmaj':[0,2,4,7,9],'pmin':[0,3,5,7,10],'phr':[0,1,3,5,7,8,10],'harm':[0,2,3,5,7,8,11],'whole':[0,2,4,6,8,10]}
def chord(root,q):
    iv={'M':[0,4,7],'m':[0,3,7],'M7':[0,4,7,11],'m7':[0,3,7,10],'7':[0,4,7,10],'sus':[0,2,7],'add9':[0,4,7,14],'m9':[0,3,7,14],'dim':[0,3,6],'5':[0,7,12],'m6':[0,3,7,9]}[q]
    return [root+i for i in iv]
class Track:
    def __init__(s,bpm,beats=4,seed=1,reverb=.35):
        s.m=pm.PrettyMIDI(initial_tempo=bpm);s.bpm=bpm;s.bpb=beats;s.r=random.Random(seed);s.rev=reverb;s.spb=60/bpm
    def inst(s,prog,drum=False): 
        i=pm.Instrument(program=prog,is_drum=drum);s.m.instruments.append(i);return i
    def n(s,i,p,b,d,v=70):
        t=b*s.spb;i.notes.append(pm.Note(int(max(1,min(127,v+s.r.randint(-5,5)))),int(p),t+s.r.uniform(0,.012),t+max(.05,d*s.spb)))
    def render(s,bars,name):
        a=s.m.fluidsynth(fs=SR,sf2_path=SF)
        L=int(bars*s.bpb*s.spb*SR)
        a=a[:L+SR*8] if len(a)>L+SR*8 else np.pad(a,(0,L+SR*8-len(a)))
        # reverb: synthetic exponential-decay noise IR
        rng=np.random.RandomState(3);t=np.arange(int(SR*2.4))/SR
        ir=rng.randn(len(t))*np.exp(-t/0.55);ir[:int(.012*SR)]*=np.linspace(0,1,int(.012*SR))
        from scipy.signal import butter,lfilter
        b,aa=butter(2,5200/(SR/2));ir=lfilter(b,aa,ir);ir/=np.sqrt((ir**2).sum())
        wet=fftconvolve(a,ir)[:len(a)]
        a=(1-s.rev)*a+s.rev*1.4*wet
        # seamless loop: overlap tail onto head
        tail=a[L:L+SR*6].copy();a=a[:L].copy();k=len(tail)
        fade=np.linspace(0,1,k)**.7
        a[:k]=a[:k]*(1)+tail*(1-fade)*0+tail*(1-fade)  # tail decays in under the start
        # gentle edge fades
        a=a/ max(1e-6,np.abs(a).max())*.8
        fo=int(.05*SR);a[:fo]*=np.linspace(0,1,fo);a[-fo:]*=np.linspace(1,0,fo)
        raw=f'/tmp/mus/{name}.raw';a.astype('<f4').tofile(raw)
        out=f'/tmp/mus/{name}.mp3'
        subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(SR),'-ac','1','-i',raw,'-af','loudnorm=I=-20:TP=-3,lowpass=f=10000','-b:a','56k','-ar','32000',out],check=True)
        os.remove(raw);return out
def melody(T,inst,key,scale,bars,prog,oct_=72,rhy=None,dens=.6,vel=72,stepmax=2,dur=1.0,rest=.15,seed=0):
    r=random.Random(T.r.random() if seed==0 else seed)
    sc=SCALES[scale];pool=[key+oct_-60+12*o+i for o in (-1,0,1) for i in sc];pool=[p for p in pool if oct_-5<=p<=oct_+10];pool.sort()
    def phrase():
        out=[];idx=len(pool)//2;b=0
        while b<bars/2*T.bpb:
            step=rhy[r.randrange(len(rhy))] if rhy else r.choice([1,1,2,.5])
            if r.random()<dens:
                idx=max(0,min(len(pool)-1,idx+r.choice([-stepmax,-1,-1,1,1,stepmax])))
                if r.random()>rest: out.append((pool[idx],b,step*dur))
            b+=step
        return out
    A=phrase();B=phrase()
    for k,ph in enumerate([A,B,A,B]):
        off=k*bars/4*T.bpb
        for p,b,d in ph:
            if b<bars/4*T.bpb or True:
                bb=off+(b%(bars/4*T.bpb))
                if b<bars/4*T.bpb*1: T.n(inst,p,bb,d,vel)
def arp(T,inst,prog,bars,pat,base=0,vel=55,dur=1.5,step=.5,beats=None):
    bpb=beats or T.bpb
    for bar in range(bars):
        ch=prog[bar%len(prog)];b=bar*bpb
        for k,ix in enumerate(pat):
            if ix is None: continue
            T.n(inst,ch[ix%len(ch)]+base+12*(ix//len(ch)),b+k*step,dur,vel)
def pads(T,inst,prog,bars,vel=50,base=0,dur=None):
    for bar in range(bars):
        for p in prog[bar%len(prog)]: T.n(inst,p+base,bar*T.bpb,(dur or T.bpb)+.1,vel)
def bass(T,inst,prog,bars,pat=(0,),vel=60,base=-24,dur=None):
    for bar in range(bars):
        r=prog[bar%len(prog)][0]
        for b in pat: T.n(inst,r+base,bar*T.bpb+b,(dur or T.bpb-b)-.05,vel)
def prog_of(key,items): return [chord(key+r,q) for r,q in items]
TR={}
def reg(f): TR[f.__name__]=f; return f

@reg
def romance():  # warm slow piano ballad, F major, strings + cello, no bells
    T=Track(60,4,11,.4);k=53
    P=prog_of(k,[(0,'M7'),(7,'M'),(9,'m7'),(5,'M7'),(2,'m7'),(7,'sus'),(0,'M7'),(7,'7')]) ; bars=16
    pi=T.inst(0);st=T.inst(48);ce=T.inst(42);vi=T.inst(40)
    arp(T,pi,[c for c in P],bars,[0,2,1,2,3,2,1,2],base=0,vel=52,dur=2.2,step=.5)
    for b in range(bars):
        c=P[b%len(P)];T.n(pi,c[0]-12,b*4,3.8,62)
    pads(T,st,P,bars,vel=40,base=0)
    # singing melody on violin/cello over bars 5-16 (first 4 bars: piano only)
    r=random.Random(7);pool=[k+12+i for i in [0,2,4,5,7,9,11,12,14]]
    idx=4
    for b in range(4,bars):
        c=P[b%len(P)];beat=0
        while beat<4:
            d=r.choice([1,1.5,2]) if beat<3 else 1
            d=min(d,4-beat);ct=[p+12 for p in c]
            cand=[p for p in pool if p%12 in {q%12 for q in c}]
            idx=min(range(len(pool)),key=lambda j:abs(pool[j]-(pool[idx]+r.choice([-2,-1,1,2])))) 
            p=pool[max(0,min(len(pool)-1,idx))]
            if beat==0:p=min(cand,key=lambda q:abs(q-p))
            T.n(vi if b>=8 else ce,p+(0 if b>=8 else 0),b*4+beat,d*.98,66);beat+=d
    T.n(ce,k-12,0,64,40)
    return T,bars
@reg
def darkromance():
    T=Track(54,4,12,.45);k=50
    P=prog_of(k,[(0,'m'),(8,'M'),(3,'M'),(10,'M'),(0,'m'),(5,'m'),(7,'7'),(0,'m')]);bars=16
    ce=T.inst(42);pi=T.inst(0);ch=T.inst(52);vi=T.inst(40)
    pads(T,ch,P,bars,vel=38,base=12)
    arp(T,pi,P,bars,[0,None,2,1,None,2,1,None],vel=45,dur=3,step=.5,base=0)
    for b in range(bars): T.n(ce,P[b%8][0]-12,b*4,3.9,70)
    r=random.Random(3);sc=[k+12+i for i in SCALES['harm']+[12,14]];idx=3
    for b in range(4,bars):
        beat=0
        while beat<4:
            d=r.choice([1,2,1.5]);d=min(d,4-beat);idx=max(0,min(len(sc)-1,idx+r.choice([-1,1,-2,2,1])))
            T.n(ce if b<10 else vi,sc[idx],b*4+beat,d,64);beat+=d
    return T,bars
@reg
def fantasy():
    T=Track(72,4,21,.45);k=50
    P=prog_of(k,[(0,'M'),(2,'M'),(7,'M'),(0,'M'),(5,'add9'),(2,'M'),(7,'M'),(9,'m')]);bars=16
    ha=T.inst(46);fl=T.inst(73);st=T.inst(48);ho=T.inst(60)
    pads(T,st,P,bars,vel=36,base=0)
    arp(T,ha,P,bars,[0,1,2,3,2,1,0,2],vel=58,dur=2,step=.5,base=12)
    r=random.Random(5);sc=[k+24+i for i in SCALES['lyd']];idx=2
    for b in range(2,bars):
        beat=0
        while beat<4:
            d=r.choice([1,1,2,.5,.5]);d=min(d,4-beat)
            if r.random()<.8: idx=max(0,min(len(sc)-1,idx+r.choice([-2,-1,1,1,2])));T.n(fl,sc[idx],b*4+beat,d*.9,64)
            beat+=d
    for b in range(0,bars,4): T.n(ho,P[b%8][0]-12+12,b*4,6,40)
    return T,bars
@reg
def mystery():
    T=Track(66,4,31,.5);k=45
    P=[chord(k,'m'),chord(k+1,'M'),chord(k,'m'),chord(k-2,'M'),chord(k+5,'m'),chord(k+1,'M'),chord(k+7,'7'),chord(k,'m')];bars=16
    pz=T.inst(45);pi=T.inst(0);ce=T.inst(8);ba=T.inst(32)
    r=random.Random(9)
    for b in range(bars):
        c=P[b%8]
        T.n(ba,c[0]-12,b*4,1.6,60)
        for j,beat in enumerate([0,1.5,2.5,3]):
            if r.random()<.75:T.n(pz,c[j%3]+12*r.choice([0,1]),b*4+beat,.35,60)
        if b%2==1 and r.random()<.8: T.n(ce,c[r.choice([1,2])]+36,b*4+r.choice([1,2,3]),1.5,45)
        if b%4==0: T.n(pi,c[0]+12,b*4,4,40);T.n(pi,c[1]+12,b*4,4,34)
    return T,bars
@reg
def thriller():
    T=Track(104,4,41,.3);k=40
    P=[chord(k,'m'),chord(k,'m'),chord(k+8,'M'),chord(k+7,'M')]*2;bars=16
    sy=T.inst(38);vl=T.inst(45);st=T.inst(48);dr=T.inst(0,True)
    for b in range(bars):
        c=P[b%8]
        for beat in range(8):T.n(sy,c[0]-12 if beat%4 else c[0]-12,b*4+beat*.5,.4,70 if beat%2==0 else 50)
        if b>=4:
            for beat in (0,1,2,3):T.n(vl,c[0]+12+(0 if beat!=3 else 3),b*4+beat,.4,64)
        if b>=8: 
            for p in c:T.n(st,p+12,b*4,4,40)
        T.n(dr,36,b*4,.3,100);T.n(dr,36,b*4+2,.3,90);T.n(dr,42,b*4+1.5,.2,50);T.n(dr,42,b*4+3.5,.2,50) if b>=2 else None
    return T,bars
@reg
def horror():
    T=Track(44,4,51,.6);k=40
    bars=16;ce=T.inst(8);st=T.inst(44);ch=T.inst(53);bl=T.inst(14);pi=T.inst(0)
    r=random.Random(13)
    for b in range(0,bars,2):
        T.n(st,k+r.choice([0,1,6]),b*4,7.8,30);T.n(st,k+12+r.choice([1,6,7]),b*4,7.8,26)
    for b in range(bars):
        if r.random()<.55:T.n(ce,r.choice([76,77,82,83,88,89]),b*4+r.choice([0,1.3,2.7]),2.5,50)
        if r.random()<.25:T.n(pi,r.choice([28,29,31,34]),b*4+r.choice([1,2,3]),4,55)
        if b%4==2:T.n(bl,r.choice([64,65,70,71]),b*4,5,45)
        if b%8==4:
            for p in (k+12,k+13,k+18):T.n(ch,p,b*4,6,34)
    return T,bars
@reg
def adventure():
    T=Track(100,4,61,.3);k=50
    P=prog_of(k,[(0,'M'),(7,'M'),(9,'m'),(5,'M'),(0,'M'),(7,'M'),(5,'M'),(7,'M')]);bars=16
    gt=T.inst(25);st=T.inst(48);fl=T.inst(72);ti=T.inst(47);ba=T.inst(33)
    arp(T,gt,P,bars,[0,2,1,2,0,2,1,2],vel=62,dur=1,step=.5,base=0)
    pads(T,st,P,bars,vel=38,base=12)
    for b in range(bars):
        T.n(ba,P[b%8][0]-24,b*4,1.8,58);T.n(ba,P[b%8][0]-24,b*4+2,1.8,52)
        if b%2==0:T.n(ti,38,b*4,1,70)
        T.n(ti,38,b*4+2.5,.5,50) if b%4==3 else None
    melody(T,fl,k,'pmaj',bars,P,oct_=74,rhy=[1,1,.5,.5,2,1.5],dens=.8,vel=68)
    return T,bars
@reg
def scifi():
    T=Track(96,4,71,.5);k=46
    P=prog_of(k,[(0,'m9'),(8,'M7'),(3,'M7'),(10,'M')]);bars=16
    pd=T.inst(89);ar=T.inst(98);sy=T.inst(80);ba=T.inst(38)
    pads(T,pd,P,bars,vel=44,base=0)
    arp(T,ar,P,bars,[0,2,3,4,3,2,4,3],vel=52,dur=.9,step=.5,base=12)
    for b in range(bars):T.n(ba,P[b%4][0]-24,b*4,3.9,60)
    melody(T,sy,k,'dor',bars,P,oct_=84,rhy=[2,1,1,3],dens=.55,vel=48,dur=1.3)
    return T,bars
@reg
def bedtime():
    T=Track(78,3,81,.5);k=60;bars=16
    P=prog_of(k,[(0,'M'),(5,'M'),(7,'M'),(0,'M'),(9,'m'),(5,'M'),(7,'sus'),(0,'M')])
    mb=T.inst(10);ce=T.inst(8);pd=T.inst(88)
    arp(T,mb,P,bars,[0,1,2],base=12,vel=50,dur=2.5,step=1,beats=3)
    r=random.Random(2);sc=[k+12+i for i in SCALES['pmaj']+[12,14]];idx=2
    for b in range(2,bars):
        beat=0
        while beat<3:
            d=r.choice([1,1,2]);d=min(d,3-beat)
            if r.random()<.85:idx=max(0,min(len(sc)-1,idx+r.choice([-1,1,1,-2,2])));T.n(mb,sc[idx]+12,b*3+beat,d*1.3,58)
            beat+=d
    pads(T,pd,P,bars,vel=26,base=-12)
    return T,bars
@reg
def hero():
    T=Track(108,4,91,.3);k=48
    P=prog_of(k,[(0,'m'),(8,'M'),(3,'M'),(10,'M'),(0,'m'),(8,'M'),(7,'M'),(7,'M')]);bars=16
    br=T.inst(61);st=T.inst(48);ti=T.inst(47);ho=T.inst(60);sn=T.inst(0,True)
    pads(T,st,P,bars,vel=46,base=12)
    for b in range(bars):
        c=P[b%8]
        for beat in (0,1,2,3):T.n(ti,43 if beat==0 else 38,b*4+beat,.5,85 if beat==0 else 55)
        if b>=4:
            for p in c:T.n(br,p,b*4,1.5,72);T.n(br,p,b*4+2,1,62)
        T.n(ho,c[0]+12,b*4,3.8,60)
        T.n(sn,38,b*4+1,.2,70);T.n(sn,38,b*4+3,.2,70)
    melody(T,br,k,'min',bars,P,oct_=72,rhy=[1,1,2,.5,.5],dens=.85,vel=76)
    return T,bars
@reg
def dystopia():
    T=Track(64,4,101,.55);k=37
    P=[chord(k,'m'),chord(k-2,'M'),chord(k+3,'M'),chord(k-5,'M')]*2;bars=16
    pd=T.inst(95);sy=T.inst(90);ba=T.inst(38);pi=T.inst(0)
    pads(T,pd,P,bars,vel=44,base=12)
    for b in range(bars):
        T.n(ba,P[b%8][0]-12,b*4,3.8,60)
        if b%2==1:T.n(pi,P[b%8][2]+24,b*4+1.5,3,42)
        if b%4==0:T.n(sy,P[b%8][1]+24,b*4,8,34)
    return T,bars
@reg
def humor():
    T=Track(124,4,111,.2);k=48
    P=prog_of(k,[(0,'M'),(0,'M'),(5,'M'),(7,'7'),(0,'M'),(9,'m'),(5,'M'),(7,'7')]);bars=16
    mr=T.inst(12);pz=T.inst(45);ba=T.inst(70);cl=T.inst(71);dr=T.inst(0,True)
    for b in range(bars):
        c=P[b%8]
        T.n(ba,c[0]-12,b*4,.9,70);T.n(ba,c[2]-12,b*4+2,.9,62)
        for beat in (1,3):T.n(pz,c[1]+12,b*4+beat,.4,58);T.n(pz,c[2]+12,b*4+beat+.5,.3,50)
        T.n(dr,42,b*4+beat*0,.2,50)
        for beat in (0,1,2,3):T.n(dr,42,b*4+beat+.5,.2,45)
    melody(T,mr,k,'pmaj',bars,P,oct_=72,rhy=[.5,.5,1,.5,.5,1],dens=.85,vel=76,dur=.7)
    melody(T,cl,k,'maj',bars,P,oct_=64,rhy=[2,1,1],dens=.5,vel=50,seed=4)
    return T,bars
@reg
def friends():
    T=Track(88,4,121,.3);k=55
    P=prog_of(k,[(0,'M'),(5,'M'),(7,'M'),(0,'M'),(9,'m'),(5,'M'),(7,'M'),(0,'M')]);bars=16
    gt=T.inst(25);pi=T.inst(0);st=T.inst(48);ba=T.inst(32);fl=T.inst(73)
    arp(T,gt,P,bars,[0,1,2,1,0,1,2,1],vel=60,dur=1.2,step=.5,base=0)
    arp(T,pi,P,bars,[None,None,2,None,None,None,2,None],vel=40,dur=2,step=.5,base=12)
    for b in range(bars):T.n(ba,P[b%8][0]-24,b*4,1.9,58);T.n(ba,P[b%8][0]-17,b*4+2,1.9,50)
    pads(T,st,P,bars,vel=30,base=12)
    melody(T,fl,k,'pmaj',bars,P,oct_=79,rhy=[1,1,2,1.5,.5],dens=.7,vel=60)
    return T,bars
@reg
def historical():
    T=Track(72,4,131,.4);k=50
    P=prog_of(k,[(0,'m'),(10,'M'),(3,'M'),(7,'m'),(0,'m'),(5,'m'),(7,'7'),(0,'m')]);bars=16
    hp=T.inst(6);st=T.inst(48);ce=T.inst(42);ob=T.inst(68)
    arp(T,hp,P,bars,[0,1,2,1,0,1,2,1],vel=64,dur=.8,step=.5,base=12)
    for b in range(bars):T.n(hp,P[b%8][0]-12,b*4,1.5,70)
    pads(T,st,P,bars,vel=34,base=0)
    for b in range(bars):T.n(ce,P[b%8][0]-12,b*4,3.9,52)
    melody(T,ob,k,'harm',bars,P,oct_=74,rhy=[1,1,2,.5,.5],dens=.7,vel=60)
    return T,bars
@reg
def spooky():
    T=Track(120,3,141,.5);k=57;bars=16  # waltz, tempo 120 => dotted pace
    P=prog_of(k,[(0,'m'),(0,'m'),(5,'M'),(0,'m'),(7,'M'),(0,'m'),(8,'M'),(7,'7')])
    mb=T.inst(10);cl=T.inst(71);pz=T.inst(45);ce=T.inst(42)
    for b in range(bars):
        c=P[b%8];T.n(ce,c[0]-24,b*3,2.8,50);
        T.n(pz,c[1]-12,b*3+1,.4,46);T.n(pz,c[2]-12,b*3+2,.4,46)
    melody(T,mb,k,'harm',bars,P,oct_=76,rhy=[1,1,1,2,.5,.5],dens=.8,vel=62,dur=1.5)
    melody(T,cl,k,'min',bars,P,oct_=60,rhy=[3,2,1],dens=.45,vel=42,seed=6)
    return T,bars
@reg
def animals():
    T=Track(92,4,151,.35);k=55
    P=prog_of(k,[(0,'M'),(7,'M'),(5,'M'),(0,'M'),(9,'m'),(5,'M'),(7,'sus'),(0,'M')]);bars=16
    fl=T.inst(73);gt=T.inst(24);pz=T.inst(45);cl=T.inst(71);ba=T.inst(32)
    arp(T,gt,P,bars,[0,2,1,2,0,2,1,2],vel=52,dur=1.3,step=.5,base=0)
    for b in range(bars):
        T.n(pz,P[b%8][0]+12,b*4+1,.4,50);T.n(pz,P[b%8][2]+12,b*4+3,.4,50);T.n(ba,P[b%8][0]-24,b*4,3.8,50)
    melody(T,fl,k,'pmaj',bars,P,oct_=79,rhy=[1,1,.5,.5,2],dens=.7,vel=58)
    melody(T,cl,k,'pmaj',bars,P,oct_=60,rhy=[2,2,1],dens=.5,vel=44,seed=8)
    return T,bars
@reg
def drama():
    T=Track(64,4,161,.45);k=45
    P=prog_of(k,[(0,'m'),(8,'M'),(3,'M'),(10,'M'),(0,'m'),(5,'m'),(7,'7'),(0,'m')]);bars=16
    pi=T.inst(0);ce=T.inst(42);st=T.inst(48);vi=T.inst(40)
    arp(T,pi,P,bars,[0,2,1,2,0,2,1,2],vel=54,dur=2,step=.5,base=12)
    for b in range(bars):T.n(pi,P[b%8][0]-12,b*4,3.9,60)
    pads(T,st,P,bars,vel=36,base=0)
    melody(T,ce,k,'min',bars,P,oct_=62,rhy=[2,1,1,3],dens=.7,vel=64,dur=1.1)
    melody(T,vi,k,'min',bars,P,oct_=74,rhy=[2,2,1,1],dens=.5,vel=50,seed=3)
    return T,bars
if __name__=='__main__':
    for nme in (sys.argv[1:] or TR):
        T,bars=TR[nme]();print(nme,T.render(bars,nme),flush=True)
