// The buzz is synthesized, so there is no audio file to ship and no show audio to license.
let context:AudioContext|undefined;

// Browsers keep audio blocked until a tap or key press, so call this from one.
export function unlockAudio(onChange:(ready:boolean)=>void){
 context??=new AudioContext();
 const report=()=>onChange(context!.state==='running');
 context.onstatechange=report;
 context.resume().then(report).catch(()=>{});
}

export function playBuzz(){
 const a=context;if(!a||a.state!=='running')return;
 const now=a.currentTime,volume=a.createGain();
 volume.gain.setValueAtTime(0.0001,now);volume.gain.exponentialRampToValueAtTime(0.25,now+0.01);
 volume.gain.setValueAtTime(0.25,now+0.4);volume.gain.exponentialRampToValueAtTime(0.0001,now+0.55);
 volume.connect(a.destination);
 // Two slightly detuned square waves give the rough edge of a buzzer.
 for(const pitch of [150,157]){const tone=a.createOscillator();tone.type='square';tone.frequency.value=pitch;tone.connect(volume);tone.start(now);tone.stop(now+0.56);}
}
