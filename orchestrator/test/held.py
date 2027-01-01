import ctypes, mmap, os, sys, time

size = 200 << 20
held = mmap.mmap(-1, size, flags=mmap.MAP_PRIVATE | mmap.MAP_ANON)
for at in range(0, size, 1 << 20):
    held[at:at + (1 << 20)] = os.urandom(1 << 20)

if sys.platform == "darwin":
    libproc = ctypes.CDLL("/usr/lib/libproc.dylib")
    usage = (ctypes.c_uint64 * 64)()

    def resident():
        libproc.proc_pid_rusage(os.getpid(), 2, usage)
        return usage[8]
else:
    ctypes.CDLL(None).madvise(ctypes.c_void_p(ctypes.addressof(ctypes.c_char.from_buffer(held))), ctypes.c_size_t(size), 21)

    def resident():
        with open("/proc/self/statm") as statm:
            return int(statm.read().split()[1]) * os.sysconf("SC_PAGE_SIZE")

while True:
    print(resident(), flush=True)
    time.sleep(0.5)
