import { isTrustedAppRequest, messageType, TOKEN_REQUEST } from './embedded-app-bridge';

const frame = {} as Window;
const origin = 'https://salud.example';

function request(source: unknown, at = origin, data: unknown = { type: TOKEN_REQUEST }) {
  return { source, origin: at, data } as MessageEvent;
}

describe('isTrustedAppRequest', () => {
  it('accepts requests from our own iframes at a trusted origin', () => {
    expect(isTrustedAppRequest(request(frame), [frame], [origin])).toBe(true);
  });

  it('rejects other windows, unknown origins and messages without a source', () => {
    expect(isTrustedAppRequest(request({}), [frame], [origin])).toBe(false);
    expect(isTrustedAppRequest(request(frame, 'https://malo.example'), [frame], [origin])).toBe(
      false,
    );
    expect(isTrustedAppRequest(request(null), [null], [origin])).toBe(false);
  });
});

describe('messageType', () => {
  it('reads the type of well-formed messages only', () => {
    expect(messageType(request(frame))).toBe(TOKEN_REQUEST);
    expect(messageType(request(frame, origin, 'texto'))).toBeNull();
    expect(messageType(request(frame, origin, { type: 3 }))).toBeNull();
    expect(messageType(request(frame, origin, null))).toBeNull();
  });
});
