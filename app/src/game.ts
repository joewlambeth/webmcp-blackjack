type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface Card {
  suit: Suit;
  rank: Rank;
  hidden: boolean;
}

export type Phase = 'idle' | 'player_turn' | 'agent_turn' | 'dealer_turn' | 'game_over';

export interface GameState {
  phase: Phase;
  playerHand: Card[];
  agentHand: Card[];
  dealerHand: Card[];
  playerScore: number;
  agentScore: number;
  dealerScore: number;
  result: string | null;
}

function score(hand: Card[]): number {
  let total = 0;
  let aces = 0;
  for (const c of hand) {
    if (c.hidden) continue;
    if (c.rank === 'A') { aces++; total += 11; }
    else if (['J', 'Q', 'K'].includes(c.rank)) total += 10;
    else total += parseInt(c.rank);
  }
  while (total > 21 && aces-- > 0) total -= 10;
  return total;
}

function freshDeck(): Card[] {
  const suits: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades'];
  const ranks: Rank[] = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
  const deck: Card[] = suits.flatMap(suit => ranks.map(rank => ({ suit, rank, hidden: false })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export class Game {
  phase: Phase = 'idle';
  playerHand: Card[] = [];
  agentHand: Card[] = [];
  dealerHand: Card[] = [];
  result: string | null = null;
  private deck: Card[] = [];
  private agentTurnWaiters: Array<(s: GameState) => void> = [];

  constructor(private onChange: (state: GameState) => void) {}

  getState(): GameState {
    return {
      phase: this.phase,
      playerHand: this.playerHand,
      agentHand: this.agentHand,
      dealerHand: this.dealerHand,
      playerScore: score(this.playerHand),
      agentScore: score(this.agentHand),
      dealerScore: score(this.dealerHand),
      result: this.result,
    };
  }

  startGame() {
    this.deck = freshDeck();
    this.playerHand = [this.draw(), this.draw()];
    this.agentHand = [this.draw(), this.draw()];
    this.dealerHand = [this.draw(), { ...this.draw(), hidden: true }];
    this.result = null;
    this.phase = 'player_turn';
    this.broadcast();
  }

  playerHit(): GameState {
    this.assertPhase('player_turn');
    this.playerHand.push(this.draw());
    if (score(this.playerHand) > 21) this.startAgentTurn();
    else this.broadcast();
    return this.getState();
  }

  playerStand(): GameState {
    this.assertPhase('player_turn');
    this.startAgentTurn();
    return this.getState();
  }

  agentHit(): GameState {
    this.assertPhase('agent_turn');
    this.agentHand.push(this.draw());
    if (score(this.agentHand) > 21) this.runDealer();
    else this.broadcast();
    return this.getState();
  }

  agentStand(): GameState {
    this.assertPhase('agent_turn');
    this.runDealer();
    return this.getState();
  }

  async waitForAgentTurn(timeoutMs = 10 * 60 * 1000): Promise<GameState> {
    if (this.phase === 'agent_turn') return this.getState();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Timed out waiting for agent turn')),
        timeoutMs
      );
      this.agentTurnWaiters.push((state) => { clearTimeout(timer); resolve(state); });
    });
  }

  private draw(): Card { return this.deck.pop()!; }

  private startAgentTurn() {
    this.phase = 'agent_turn';
    this.broadcast();
    const state = this.getState();
    this.agentTurnWaiters.splice(0).forEach(r => r(state));
  }

  private runDealer() {
    this.phase = 'dealer_turn';
    this.dealerHand.forEach(c => c.hidden = false);
    while (score(this.dealerHand) < 17) this.dealerHand.push(this.draw());
    this.phase = 'game_over';
    this.result = this.computeResult();
    this.broadcast();
  }

  private computeResult(): string {
    const p = score(this.playerHand);
    const a = score(this.agentHand);
    const d = score(this.dealerHand);
    const wins = (n: number) => n <= 21 && (d > 21 || n > d);
    const ties = (n: number) => n <= 21 && n === d && d <= 21;
    return [
      p > 21 ? 'player bust' : wins(p) ? 'player wins' : ties(p) ? 'player ties' : 'player loses',
      a > 21 ? 'agent bust'  : wins(a) ? 'agent wins'  : ties(a) ? 'agent ties'  : 'agent loses',
      d > 21 ? 'dealer bust' : `dealer ${d}`,
    ].join(' | ');
  }

  private assertPhase(expected: Phase) {
    if (this.phase !== expected)
      throw new Error(`Expected phase "${expected}", current phase is "${this.phase}"`);
  }

  private broadcast() { this.onChange(this.getState()); }
}
