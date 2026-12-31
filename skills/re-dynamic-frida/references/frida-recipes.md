# Frida Recipes

Short, copy-ready hooks for Windows, Linux, Android, and iOS targets. Adjust module, class, and offset values to the binary.

## Attach & Bootstrap

```bash
frida -n app.exe -l hooks.js
frida -U -f com.example.app -l hooks.js --no-pause
frida-trace -n app.exe -i "BCrypt*" -i "WinHttp*"
```

```javascript
function log(...args) {
  console.log(args.map(String).join(' '));
}
setImmediate(() => log('attached', Process.arch, Process.platform));
```

## Windows API & Crypto / Process Tracing

```javascript
const createProc = Module.getExportByName('kernel32.dll', 'CreateProcessW');
Interceptor.attach(createProc, {
  onEnter(args) {
    log('CreateProcessW app=', args[0].isNull() ? '' : args[0].readUtf16String(),
        'cmd=', args[1].isNull() ? '' : args[1].readUtf16String());
  },
});

const recvFn = Module.findGlobalExportByName?.('recv') ?? Module.findExportByName(null, 'recv');
if (recvFn) {
  Interceptor.attach(recvFn, {
    onEnter(args) { this.buf = args[1]; },
    onLeave(retval) {
      const n = retval.toInt32();
      if (n > 0) log(hexdump(this.buf, { length: Math.min(n, 256) }));
    },
  });
}
```

## Native Function & Stripped RVA Hooks

```javascript
const fn = Module.getExportByName('libnative.so', 'nativeSign');
Interceptor.attach(fn, {
  onEnter(args) {
    this.input = args[1].readUtf8String();
    log('sign in=', this.input);
  },
  onLeave(retval) {
    log('sign out=', retval.readUtf8String());
  },
});

// Stripped binary: hook RVA offset found in Ghidra (VA - ImageBase)
const base = Module.findBaseAddress('target.exe');
if (base) {
  Interceptor.attach(base.add(0x1a20), {
    onEnter(args) { log('rva 0x1a20 args:', args[0], args[1]); },
    onLeave(retval) { log('rva 0x1a20 ret:', retval); },
  });
}
```

## Anti-Debug Bypass (Windows)

```javascript
const isDbg = Module.getExportByName('kernel32.dll', 'IsDebuggerPresent');
Interceptor.replace(isDbg, new NativeCallback(() => 0, 'int', []));

const ntQuery = Module.getExportByName('ntdll.dll', 'NtQueryInformationProcess');
Interceptor.attach(ntQuery, {
  onEnter(args) {
    this.infoClass = args[1].toInt32();
    this.outBuf = args[2];
  },
  onLeave(retval) {
    if (retval.toInt32() === 0 && (this.infoClass === 7 || this.infoClass === 0x1e)) {
      this.outBuf.writePointer(ptr(0));
    }
  },
});
```

## TLS Keylog & Mobile Pinning

```javascript
// BoringSSL / OpenSSL keylog hook
const keylog = Module.findGlobalExportByName?.('SSL_CTX_set_keylog_callback')
  ?? Module.findExportByName(null, 'SSL_CTX_set_keylog_callback');
if (keylog) {
  Interceptor.attach(keylog, { onEnter(args) { log('keylog ctx=', args[0]); } });
}

// Android Java OkHttp3 pinning bypass + class search
Java.perform(() => {
  const Pinner = Java.use('okhttp3.CertificatePinner');
  Pinner.check.overload('java.lang.String', 'java.util.List').implementation = function () { return; };

  const Cls = Java.use('com.example.auth.License');
  Cls.validate.implementation = function (key) {
    const ok = this.validate(key);
    log('License.validate key=', key, 'ok=', ok);
    return ok;
  };
});
```

## Memory Allocation / Unpacker Watch

```javascript
const vp = Module.getExportByName('kernel32.dll', 'VirtualProtect');
Interceptor.attach(vp, {
  onEnter(args) {
    const addr = args[0];
    const size = args[1].toUInt32();
    const prot = args[2].toUInt32();
    if (prot === 0x20 || prot === 0x40) { // PAGE_EXECUTE_READ / PAGE_EXECUTE_READWRITE
      log('VirtualProtect RX/RWX', addr, 'size=0x' + size.toString(16));
    }
  },
});
```
