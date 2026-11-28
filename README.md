# Buzzer Quiz

A real-time multiplayer quiz game: players join from their phones, buzz in to claim a place in the answer queue, and the host awards points for correct answers.

## Run it

Requires Node.js 18 or newer. No dependencies or database are needed.

```sh
npm start
```

Open the **Host panel** URL printed in the terminal on the host's device. Players connected to the same network can scan the QR code or open the **Players join** URL. Keep the host URL private; its key grants control of the game. Set `PORT` or `HOST_KEY` in the environment to customize the port or host key.

## Play

1. Players enter a name and join.
2. The host enters an optional question and point value, then starts the round.
3. Players buzz in; the host closes the buzzers to establish the queue.
4. The host marks each response correct or incorrect. A correct answer earns the round's points.
5. Start the next question. The leaderboard updates live.
