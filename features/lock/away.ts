// Times the app leaves the screen on purpose: the wallet opening to sign, a
// permission prompt, the share sheet, the phone's own PIN screen. Leaving for
// one of these doesn't lock the app; leaving any other way does.

let trips = 0

export function isAwayOnPurpose(): boolean {
  return trips > 0
}

export async function whileAway<T>(run: () => Promise<T>): Promise<T> {
  trips += 1
  try {
    return await run()
  } finally {
    // The app reports itself active a moment after the wallet or dialog closes.
    setTimeout(() => {
      trips -= 1
    }, 1500)
  }
}
