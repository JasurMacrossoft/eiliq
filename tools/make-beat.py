# Writes the demo track (media/beat.mp3). Synthesised from scratch, so it is free to share.
import numpy as np, wave, subprocess, sys, os
sr=44100; BPM=130; S=60/BPM/4; BARS=16; N=int(sr*S*16*BARS); L=np.zeros(N); R=np.zeros(N); rng=np.random.default_rng(7)
def add(step,x,g=1,pan=0):
    i=int(step*S*sr); x=x[:max(0,N-i)]*g; L[i:i+len(x)]+=x*(1-max(0,pan)); R[i:i+len(x)]+=x*(1+min(0,pan))
def T(d): return np.arange(int(d*sr))/sr
t=T(.32); kick=np.sin(2*np.pi*(46*t+7.5*(1-np.exp(-t*26))))*np.exp(-t*9); kick[:200]+=np.linspace(.4,0,200)
t=T(.2); n=rng.normal(size=len(t)); clap=np.diff(n,prepend=0)*.5*(np.exp(-t*26)+.7*(t>.011)*np.exp(-np.maximum(0,t-.011)*30))
t=T(.05); hat=np.diff(np.diff(rng.normal(size=len(t)),prepend=0),prepend=0)*np.exp(-t*90)*.22
def tom(f): t=T(.16); return np.sin(2*np.pi*(f*t+f*.02*(1-np.exp(-t*30))))*np.exp(-t*17)
def hz(m): return 440*2**((m-69)/12)
def sq(m,d,duty=.5,bits=0,dec=5):
    t=T(d); x=np.where((hz(m)*t)%1<duty,1.,-1.)*np.exp(-t*dec)*np.minimum(1,np.minimum(t/.003,(d-t)/.01))
    return np.round(x*8)/8
def lp(x,a):
    y=np.empty_like(x); s=0
    for i,v in enumerate(x): s+=(v-s)*a; y[i]=s
    return y
KICK=[0,3,8,11]; CLAP=[4,7,12]; TOM=[(2,150),(5,190),(10,150),(13,220),(15,170)]
roots=[45,45,41,43]; lead=[[69,0,72,0,74,72,0,69,0,67,69,0,0,64,67,0],[69,0,72,0,76,74,0,72,0,74,72,0,69,0,0,0],[65,0,69,0,72,69,0,65,0,67,69,0,0,72,69,0],[67,0,71,0,74,71,0,67,79,0,76,0,74,0,71,0]]
bass={m:lp(sq(m-12,.2,.5,dec=4),.09) for m in set(roots)|{r+12 for r in roots}}
for b in range(BARS):
    o=b*16; brk=b in(7,15)
    for k in KICK:
        if not(brk and k>7): add(o+k,kick,.95)
    for k in range(0,16,4): add(o+k,kick,.6)
    if b>=2:
        for c in CLAP: add(o+c,clap,.42)
    if b>=1:
        for h in range(0,16,2): add(o+h,hat,.5 if h%4 else .8,.25 if h%4 else -.25)
    if b>=4:
        for s,f in TOM: add(o+s,tom(f),.34,.3 if s%2 else -.3)
    r=roots[b//1%4]
    for k in [0,3,4,8,11,12]: add(o+k,bass[r+(12 if k==11 else 0)],.8)
    if b>=4 and b not in(8,9):
        for i,m in enumerate(lead[b%4]):
            if m: add(o+i,lp(sq(m+12,.15,.25,dec=9),.45),.17,.2); add(o+i+3,lp(sq(m+12,.12,.25,dec=12),.3),.06,-.6)
    if b%4==3:
        for i,m in enumerate([81,84,88,93]): add(o+12+i,sq(m,.08,.125,dec=14),.10,-.3+.2*i)
x=np.stack([L,R],1); x=np.tanh(x*1.05); x/=np.abs(x).max()/.89
out=sys.argv[1]; w=wave.open(out+'.wav','wb'); w.setparams((2,2,sr,0,'NONE','')); w.writeframes((x*32767).astype('<i2').tobytes()); w.close()
subprocess.run(['ffmpeg','-v','error','-y','-i',out+'.wav','-b:a','160k','-map_metadata','-1',out],check=True); os.remove(out+'.wav'); print(len(x)/sr,'s')
