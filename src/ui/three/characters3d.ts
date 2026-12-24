import type { Appearance } from '../../engine';
import { characterDef } from '../characters';
import { CAST } from './cast';
import { Performer } from './cast/performer';
import type { Piece } from './pieceStage';

export type { Piece, Pose, Reaction } from './pieceStage';

export function createCharacter(look: Appearance, height: number): Piece {
  return Performer.create(CAST[characterDef(look.character).id], look, height);
}
