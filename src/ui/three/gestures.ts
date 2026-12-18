// Deviazioni dalla posa condivisa, in radianti. Il polso destro porta l'attrezzo.
// Ogni gesto segue il tempo della pedina e si raccorda alla camminata nella Figure.
type Gesture = (beat:number, sweep:number, pulse:number) => readonly [number,number,number,number];
const signatures: Record<string,Gesture> = {
  // busto, saluto con il braccio libero, gomito destro, polso
  banchiere: (_,s,p)=>[.12*s,-.6,-.42*p,.48*s], // mostra la moneta
  poliziotto: (_,s,p)=>[.06*s,.18*p,-.26,.08],
  ladro: (b,s)=>[-.27*s,-.86+.25*b,-.45,.17],
  muratore: (b,_,p)=>[.16*b,-.35,-.65*p,.18*b],
  signora: (_,s)=>[.21*s,.31*s,-.18,.54*s],
  detective: (_,s,p)=>[-.18*s,-.74,-.68*p,-.12],
  sindaco: (b,s)=>[.23*s,.45*b,-.31,.2*s],
  pilota: (b,s)=>[.32*s,-.46,-.38*b,.65*b],
  chef: (b,_,p)=>[.08*b,-.49,-.62*p,.61*p],
  dottoressa: (_,s,p)=>[-.1*s,-.36*p,-.24,-.12*s],
  affarista: (b,s)=>[.18*s,-.76,-.28*b,-.24],
  postino: (b,_,p)=>[-.16*b,.17,-.46*p,.35*b],
  giornalista: (_,s,p)=>[.22*s,-.95,-.81*p,.05],
  aviatore: (b,s)=>[.29*s,-.62+.23*s,-.14,.6*b],
  pompiere: (b,_,p)=>[-.19*b,.13,-.39*p,.25*b],
  atleta: (b,_,p)=>[.2*b,.24*p,-.49*p,.13],
  capitano: (_,s)=>[.17*s,-.21,-.37,.64*s],
  mago: (b,s)=>[-.32*s,.29*s,-.39*b,.72*s],
  pasticcera: (_,s,p)=>[.13*s,-.63,-.26*p,-.09*s],
  giardiniere: (b,s)=>[-.1*s,-.55+.25*s,-.46,.38*b],
};

export function signature(id:string, time:number) {
  const b=Math.sin(time*8);
  return signatures[id](b,Math.sin(time*4),Math.max(0,b));
}
