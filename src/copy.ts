// Every word the game shows or says.
export const copy = {
  help: {
    denied: {
      title: 'Motion access is off',
      steps: [
        'Open in Safari or Chrome, not inside a chat app.',
        'Close this tab, open the link again and tap Allow.',
      ],
    },
    unsupported: {
      title: 'This game needs a phone with motion sensors',
      steps: ['Open in Safari or Chrome on a phone.'],
    },
    retry: 'Try again',
  },
  sneak: {
    holdStill: (player: number) => `Player ${player}, hold the phone flat in both hands. Stay still.`,
    paused: 'Paused. Hold the phone flat and stay still.',
    walkTo: (player: number, next: number) => `Player ${player}: Walk to Player ${next}`,
    handOver: 'I have the lamp',
    handOverHint: (next: number) => `Player ${next} holds this when they have the phone`,
    stop: 'Hinto!',
    dontMove: 'Everyone freeze!',
    go: 'Go!',
    caught: 'The guard saw you move!',
    spilled: 'Oil spilled!',
    oil: (n: number) => `Oil ${n}`,
    seconds: (n: number) => `${n} s`,
    roundOver: 'Round 1 done. Pick your plan for round 2.',
    plans: { 'fast-smooth': 'Fast but smooth', 'stop-start': 'Slow with stops and starts' },
    firstTry: 'First try',
    result: 'Oil left',
    won: 'The lamp is safe!',
    idea: "The lamp doesn't mind speed. It minds sudden changes in speed.",
    lost: 'The lamp went out. Try again!',
    next: 'Continue',
  },
} as const
