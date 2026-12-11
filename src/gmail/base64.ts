export function base64UrlEncode(data:Buffer|string):string{return Buffer.from(data).toString('base64url');}
export function base64UrlDecode(data:string):Buffer{return Buffer.from(data||'','base64url');}
export function wrapBase64(data:Buffer):string{return data.toString('base64').replace(/(.{76})/g,'$1\r\n').replace(/\r\n$/,'');}
