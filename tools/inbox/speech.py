"""Local transcription subprocess. Receives bounded 16 kHz mono PCM over stdin."""
import sys
import numpy as np
from faster_whisper import WhisperModel

model = WhisperModel(sys.argv[1], local_files_only=True, device='cpu', compute_type='int8', cpu_threads=2)
samples = np.frombuffer(sys.stdin.buffer.read(), dtype='<i2').astype('float32') / 32768
segments, _ = model.transcribe(samples, beam_size=1)
print(' '.join(segment.text for segment in segments))
