import { useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useWebMCP } from '@mcp-b/react-webmcp';
import { Game } from './game';
import type { Card, GameState } from './game';

const SUIT_SYMBOL: Record<string, string> = {
  hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠',
};
const RED_SUITS = new Set(['hearts', 'diamonds']);

const IDLE_STATE: GameState = {
  phase: 'idle',
  playerHand: [], agentHand: [], dealerHand: [],
  playerScore: 0, agentScore: 0, dealerScore: 0,
  result: null,
};

function CardView({ card }: { card: Card }) {
  if (card.hidden) {
    return <div style={cardBase('#1a3a5c')}><span style={{ fontSize: 28, color: '#4a7ab5' }}>🂠</span></div>;
  }
  const color = RED_SUITS.has(card.suit) ? '#c0392b' : '#1a1a2e';
  return (
    <div style={cardBase('white')}>
      <div style={{ color, fontWeight: 700, lineHeight: 1 }}>
        <div style={{ fontSize: 15 }}>{card.rank}</div>
        <div style={{ fontSize: 18 }}>{SUIT_SYMBOL[card.suit]}</div>
      </div>
    </div>
  );
}

function Hand({ cards, label, score, active }: {
  cards: Card[]; label: string; score: number; active: boolean;
}) {
  return (
    <div style={{
      marginBottom: 20, padding: '12px 16px', borderRadius: 12,
      background: active ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.15)',
      border: active ? '2px solid rgba(255,255,255,0.6)' : '2px solid transparent',
      transition: 'all 0.2s',
    }}>
      <div style={{ fontWeight: 600, marginBottom: 10, fontSize: 14, opacity: 0.9 }}>
        {label}
        {cards.length > 0 && <span style={{ marginLeft: 8, opacity: 0.7 }}>— {score}</span>}
        {active && <span style={{ marginLeft: 8, color: '#f1c40f' }}>◀ active</span>}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {cards.length === 0
          ? <span style={{ opacity: 0.4, fontStyle: 'italic', fontSize: 13 }}>no cards yet</span>
          : cards.map((c, i) => <CardView key={i} card={c} />)
        }
      </div>
    </div>
  );
}

export default function App() {
  const [gs, setGs] = useState<GameState>(IDLE_STATE);

  // Stable game instance for the lifetime of the component
  const gameRef = useRef<Game | null>(null);
  if (!gameRef.current) gameRef.current = new Game(setGs);
  const game = gameRef.current;

  // --- MCP tools (registered once, handlers use stable game ref) ---

  useWebMCP({
    name: 'wait_for_my_turn',
    description:
      'Block until it is the agent\'s turn to play. Returns the full game state when unblocked. ' +
      'Call this at the top of every loop iteration.',
    handler: async () => game.waitForAgentTurn(),
  }, []);

  useWebMCP({
    name: 'get_game_state',
    description: 'Return the current game state immediately without waiting.',
    handler: async () => game.getState(),
  }, []);

  useWebMCP({
    name: 'hit',
    description:
      'Draw a card for the agent. Only valid when phase is "agent_turn". ' +
      'Returns updated game state including the new card.',
    handler: async () => {
      try { return game.agentHit(); }
      catch (e) { return { error: (e as Error).message }; }
    },
  }, []);

  useWebMCP({
    name: 'stand',
    description:
      'End the agent\'s turn without drawing. Triggers the dealer to play and resolves the round. ' +
      'Returns the final game state.',
    handler: async () => {
      try { return game.agentStand(); }
      catch (e) { return { error: (e as Error).message }; }
    },
  }, []);

  // --- UI ---

  const phase = gs.phase;

  const statusText = () => {
    if (phase === 'idle')         return 'Press New Game to start';
    if (phase === 'player_turn')  return 'Your turn — Hit or Stand';
    if (phase === 'agent_turn')   return 'Agent is thinking…';
    if (phase === 'dealer_turn')  return 'Dealer is playing…';
    if (phase === 'game_over')    return gs.result ?? 'Game over';
    return '';
  };

  return (
    <div style={tableStyle}>
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 24, letterSpacing: 2 }}>
        ♠ Blackjack
      </h1>

      <div style={{ width: '100%', maxWidth: 560 }}>
        <Hand cards={gs.dealerHand} label="Dealer"          score={gs.dealerScore} active={phase === 'dealer_turn'} />
        <Hand cards={gs.agentHand}  label="Agent (Claude)"  score={gs.agentScore}  active={phase === 'agent_turn'} />
        <Hand cards={gs.playerHand} label="You"             score={gs.playerScore} active={phase === 'player_turn'} />
      </div>

      <div style={{ margin: '20px 0', fontSize: 16, fontWeight: 600, minHeight: 24 }}>
        {statusText()}
      </div>

      <div style={{ display: 'flex', gap: 12 }}>
        {phase === 'player_turn' && (
          <>
            <Btn label="Hit"   color="#e74c3c" onClick={() => game.playerHit()} />
            <Btn label="Stand" color="#2980b9" onClick={() => game.playerStand()} />
          </>
        )}
        {(phase === 'idle' || phase === 'game_over') && (
          <Btn label="New Game" color="#8e44ad" onClick={() => game.startGame()} />
        )}
      </div>
    </div>
  );
}

function Btn({ label, color, onClick }: { label: string; color: string; onClick: () => void }) {
  return <button onClick={onClick} style={btnStyle(color)}>{label}</button>;
}

const tableStyle: CSSProperties = {
  minHeight: '100vh',
  background: 'radial-gradient(ellipse at center, #276221 0%, #1a4a16 100%)',
  color: 'white',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  padding: '32px 16px',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};

const cardBase = (bg: string): CSSProperties => ({
  width: 56, height: 82, background: bg, borderRadius: 8,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  border: '1px solid rgba(0,0,0,0.2)',
  boxShadow: '2px 3px 6px rgba(0,0,0,0.35)', flexShrink: 0,
});

const btnStyle = (bg: string): CSSProperties => ({
  padding: '12px 28px', fontSize: 16, fontWeight: 700,
  background: bg, color: 'white', border: 'none', borderRadius: 8,
  cursor: 'pointer', boxShadow: '0 4px 8px rgba(0,0,0,0.3)', letterSpacing: 0.5,
});
