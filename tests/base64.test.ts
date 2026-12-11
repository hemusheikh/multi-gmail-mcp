import test from 'node:test';import assert from 'node:assert/strict';import {base64UrlEncode,base64UrlDecode} from '../src/gmail/base64.js';
test('base64url round trip handles UTF-8 and binary',()=>{const input=Buffer.from('Hello ✓ \0 Gmail','utf8');const enc=base64UrlEncode(input);assert.equal(/[+/=]/.test(enc),false);assert.deepEqual(base64UrlDecode(enc),input);});
