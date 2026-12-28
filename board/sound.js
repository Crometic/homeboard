// 타이머가 끝날 때 나는 짧고 작은 소리. 파일 없이 만든다.
const NOTES = [[523.25, 0], [659.25, 0.22]];
const LOUDNESS = 0.12;
let audio;

// 아이패드는 손으로 누른 순간에만 소리를 켤 수 있어 타이머를 시작할 때 준비해 둔다.
export function readySound() {
  try {
    audio ??= new AudioContext();
    audio.resume().catch(() => {});
  } catch (error) {
    console.warn('소리를 준비하지 못함', error);
  }
}

export function chime() {
  if (audio?.state !== 'running') return; // 가는 중에 앱을 다시 열었으면 조용히 끝난다.
  for (const [pitch, delay] of NOTES) {
    const at = audio.currentTime + delay;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(LOUDNESS, at + 0.03);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.9);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 1);
  }
}
