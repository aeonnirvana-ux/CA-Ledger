import test from 'node:test';
import assert from 'node:assert/strict';
import { createVaultToken, verifyVaultPasscode, verifyVaultToken } from './vaultAuth';

test('verifyVaultPasscode accepts matching client PAN or partner PIN and rejects invalid values', () => {
  assert.deepEqual(verifyVaultPasscode('aabcm4512k', 'AABCM4512K'), {
    valid: true,
    method: 'PAN',
  });
  assert.deepEqual(verifyVaultPasscode('1234', 'AABCM4512K'), {
    valid: true,
    method: 'PARTNER_PIN',
  });
  assert.deepEqual(verifyVaultPasscode('WRONGPAN00', 'AABCM4512K'), {
    valid: false,
    method: null,
  });
});

test('HMAC vault tokens verify only for the matching clientId and reject tampering', () => {
  const { token } = createVaultToken(7, 60_000);
  assert.equal(verifyVaultToken(token, 7), true);
  assert.equal(verifyVaultToken(token, 8), false);
  assert.equal(verifyVaultToken(`${token}tampered`, 7), false);

  const expired = createVaultToken(7, -1000);
  assert.equal(verifyVaultToken(expired.token, 7), false);
});
