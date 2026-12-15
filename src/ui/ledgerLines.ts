// Le righe "chi ha guadagnato o perso cosa" fra due stati (riquadro "Ultima mossa" e studio del replay).
import { spaceName } from '../i18n';
import type { GameState } from '../engine';
import { money } from './view';

export function changesBetween(a:GameState,b:GameState){
  const rows:string[]=[];
  for(const p of b.players){
    const old=a.players[p.id].money;
    if(p.money!==old)rows.push(`${p.name} · ${money(old)} → ${money(p.money)}`);
  }
  for(const id of new Set([...Object.keys(a.ownership),...Object.keys(b.ownership)])){
    const before=a.ownership[id]?.owner,after=b.ownership[id]?.owner;
    if(before!==after)rows.push(`${spaceName(id)} · ${a.players[before]?.name??'—'} → ${b.players[after]?.name??'—'}`);
  }
  const bid=b.auction;
  if(bid && !bid.secret && bid.highestBidder!=null && a.auction?.highestBid!==bid.highestBid)
    rows.push(`${b.players[bid.highestBidder].name} · ${spaceName(bid.spaceId)} · ${money(bid.highestBid)}`);
  return rows;
}
