---
title: Who is using my GPU? nvidia-smi aliases and a USE-method checklist
date: 2026-11-27 07:00:00
tags: [GPU, nvidia, CUDA, linux, performance, dotfiles]
---

A shared RTX 5090 runs about nine processes at once. This is the toolkit I use to answer "who is using it and is it actually busy", following Brendan Gregg's USE method: for every resource check Utilization, Saturation and Errors before tuning anything.

<!-- more -->

## Utilization is not occupancy

- `utilization.gpu` is the percent of the sample window in which at least one kernel was running. One tiny kernel in a loop reads 100%.
- `utilization.memory` is the percent of time the memory bus was busy, not VRAM used.
- `pmon` `sm` is the same time-based number per process. With several contexts time-slicing, the per-process numbers do not add up to a meaningful total.
- Occupancy (resident warps per SM) is not in nvidia-smi. Use `ncu` per kernel or DCGM fields 1002 SM active, 1003 SM occupancy, 1004 tensor active, 1005 DRAM active.

Reading the combination matters more than any one number. On my box right now: util 100%, memory util 17%, SM clock 2317 of 3105 MHz, `SW Power Cap: Active`. That is a compute-bound GPU held back by its power limit, not a GPU at its limit.

## The aliases

| alias | what it does |
|---|---|
| `smi`, `wsmi`, `smil` | plain, watched, list |
| `smiw` | per-second power, temp, util, clocks, memory with timestamps (`dmon`) |
| `smiu` | one CSV line per second: util, mem, temp, power, SM clock |
| `smip` | per-process sm and mem % (`pmon`, two samples) |
| `smiapps` | PID, process, VRAM per compute process |
| `smith`, `gpuclk` | throttle reasons, live clocks vs max |
| `gpupcie`, `gpupcie1` | PCIe generation and width, live rx/tx |
| `gpuxid` | Xid and GSP errors from the kernel log |
| `nt` | nvtop |

Functions: `gpuwho` (PID, VRAM, user, uptime, command), `gpumem`, `gpufiles` (who has `/dev/nvidia*` open; sees containers), `gputhrottle`, `gpuocc` (DCGM), `swapwho`, `gpunode PID`.

A `-` in `smip` means that process launched no kernels during that second. One sample is mostly dashes, which is why the alias takes two.

## The 60-second checklists

`gpu60` prints, in order: load, util/mem/clock/power, active throttle reasons, PCIe link, per-process pmon, Xid errors, PSI, top swappers. `use60` is the host version: dmesg, `vmstat 1`, per-CPU `mpstat`, `pidstat`, `iostat -xz`, memory and swap, PSI, network.

How to read them:

1. `vmstat`: `r` above the CPU count means CPU saturation; `b` and `wa` mean disk; `si/so` means swapping.
2. `iostat -xz`: `await` and `aqu-sz` are disk saturation, `%util` alone lies on NVMe.
3. `/proc/pressure/*` (PSI): the percent of time tasks were stalled on CPU, memory or IO. It is saturation measured directly. `full` means everyone stalled.
4. GPU: clocks below max plus a throttle reason is your answer; clocks at max plus low SM% means feed the GPU better.

## Debugging CUDA, in order

1. `compute-sanitizer` (`csan`) on a small input: illegal access, uninitialized reads. `csanrace` and `csansync` for races and sync misuse.
2. `nsys` (`nsysq ./app`) for the timeline. Look for gaps between kernels (CPU launch or sync overhead), time in memcpy (PCIe), and the top kernels by total time.
3. `ncu` (`ncuq`, `ncufull`) only on the top few kernels. SM % and DRAM % against peak: both low is latency or occupancy, DRAM high is memory-bound, SM high is compute-bound.
4. Re-measure wall clock. A kernel win that does not move end-to-end time means the bottleneck is elsewhere.

The markdown wrappers `nsys-md`, `ncu-md`, `perf-md` and `cuda-sanitize-md` print these in a few lines instead of megabytes.

## Installing the extras

- `dcgmi`: `sudo apt install datacenter-gpu-manager && sudo systemctl enable --now nvidia-dcgm`. `gpuocc` prints this if it is missing. Consumer cards may not expose every profiling field.
- `ncu` and `nsys` come with the CUDA toolkit in `/usr/local/cuda-12/bin`; `nvtop` from snap or apt.
- `perf` needs sudo here (`perf_event_paranoid=4`).
