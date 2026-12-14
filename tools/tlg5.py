"""TLG5 decoder. Format reference: GARbro ImageTLG.cs / W.Dee TLG5 specification.
Only the actually observed TLG5 raw variant is accepted; TLG6 is rejected.
"""
import struct
from pathlib import Path
import numpy as np
from PIL import Image

def read_tlg5(path):
    b=Path(path).read_bytes()
    if b[:11] != b"TLG5.0\x00raw\x1a": raise ValueError("Unsupported TLG signature")
    c=b[11]; w,h,bh=struct.unpack_from("<III",b,12)
    if c not in (3,4) or w*h>20000000: raise ValueError("Invalid TLG geometry")
    pos=24+((h-1)//bh+1)*4; ring=bytearray(4096); z=0
    pixels=np.zeros((h,w,c),dtype=np.uint8)
    for y in range(0,h,bh):
        count=min(bh,h-y)*w; channels=[]
        for channel in range(c):
            mark=b[pos];size=struct.unpack_from("<I",b,pos+1)[0];pos+=5
            chunk=b[pos:pos+size];pos+=size;decoded=bytearray()
            if mark:
                decoded.extend(chunk)
            else:
                i=0;flags=0
                while i<size:
                    flags >>= 1
                    if flags&256==0: flags=chunk[i]|0xff00;i+=1
                    if flags&1:
                        m=chunk[i]|((chunk[i+1]&15)<<8);n=(chunk[i+1]>>4)+3;i+=2
                        if n==18:n+=chunk[i];i+=1
                        for _ in range(n):
                            value=ring[m];m=(m+1)&4095;decoded.append(value);ring[z]=value;z=(z+1)&4095
                    else:
                        value=chunk[i];i+=1;decoded.append(value);ring[z]=value;z=(z+1)&4095
            if len(decoded)!=count:raise ValueError("TLG channel length mismatch")
            channels.append(np.frombuffer(decoded,dtype=np.uint8).reshape(-1,w))
        block=np.stack(channels,axis=2).astype(np.uint16)
        block[:,:,0]+=block[:,:,1];block[:,:,2]+=block[:,:,1]
        # Horizontal delta resets on each scanline, then adds the previous line.
        block=np.cumsum(block,axis=1,dtype=np.uint32)
        for j in range(block.shape[0]):
            pixels[y+j]=(block[j]+(pixels[y+j-1] if y+j else 0))&255
    order=[2,1,0]+([3] if c==4 else [])
    return Image.fromarray(pixels[:,:,order],"RGBA" if c==4 else "RGB")
