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
} as const
