/** The message a JoyID key signs to sign in. The server rebuilds it to check the signature. */
export function signInMessage(address: string, at: string) {
  return `Sign in to GigEarn\n\nAddress: ${address}\nTime: ${at}`;
}
