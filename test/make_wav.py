"""Generate stereo test WAVs that are fed to Chrome as a fake microphone.
L -> CH1, R -> CH2. 48 kHz, 16-bit.
"""
import sys, wave
import numpy as np

FS = 48000

def write(path, L, R):
    x = np.stack([L, R], axis=1)
    x = np.clip(np.round(x * 32767), -32768, 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(FS)
        w.writeframes(x.tobytes())

out = sys.argv[1]
t = np.arange(FS * 20) / FS
# 1) quiet mic-like sine, CH2 leads CH1 by 60 deg
write(out + '/sine440_ph60.wav',
      0.08 * np.sin(2*np.pi*440*t),
      0.05 * np.sin(2*np.pi*440*t + np.deg2rad(60)))
# 2) higher frequency: only ~9.6 samples per period at 48 kHz
write(out + '/sine5k_ph90.wav',
      0.30 * np.sin(2*np.pi*5000*t),
      0.30 * np.sin(2*np.pi*5000*t + np.deg2rad(90)))
print('ok')
