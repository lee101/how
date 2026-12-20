---
title: Why a fast GPU box is slow - measuring an RTX 5090 on a 2016 Xeon
date: 2026-11-27 08:00:00
tags: [GPU, performance, pcie, numa, linux, brendan-gregg]
---

The GPU is a 2025 RTX 5090. The host is two 2016 Xeon E5-2697 v4 sockets. I measured where the time goes before touching anything.

<!-- more -->

## 1. The PCIe link is a fifth of what the card can do

The card advertises 32 GT/s (Gen5) x16. The link trains at 8 GT/s: `LnkSta: Speed 8GT/s (downgraded), Width x16`. Broadwell only speaks PCIe 3.0. A 256 MiB pinned copy test:

| direction | measured | Gen5 x16 typical |
|---|---|---|
| host to device | 12.0 GB/s | about 55 GB/s |
| device to host | 10.0 GB/s | about 55 GB/s |

Consequence: any design that streams weights each step is capped by the bus, not the GPU. Streaming a diffusion transformer per call, or running MoE experts from the CPU, pays this every time. Making Z-Image fully resident moved p50 from 14.8 s to 4.9 s. The fix for this class of problem is residency, not kernels.

## 2. The GPU runs at its minimum power limit

The 5090 has a 400 W minimum and a 600 W default. It is at 400 W, `SW Power Cap: Active`, with 412 W draw, 2317 MHz against a 3105 MHz maximum, 73 C and no thermal throttle. Utilization reads 100% while memory utilization reads 17%: compute-bound and power-limited. Raising the limit is the cheapest possible speedup, and the experiment is on the todo list because this box has had GSP firmware crashes under concurrent CUDA load.

## 3. Nine tenants, one hot

`gpu60` shows 24.8 of 32.6 GiB held by nine processes. One of them, the local inference server, does nearly all the computing: 31 to 87% SM per sample, 16 GB. The rest hold VRAM idle. "Who is using the GPU" and "who is holding the GPU" are different questions, and `gpuwho` plus `smip` answer them separately.

## 4. NUMA: real, but only 4%

The GPU hangs off node 1, which has 64 GB and 7.8 GB free. Node 0 has 193 GB. Every service is allowed on all 72 CPUs. I expected a large penalty, so I measured it:

- bound to node 0: 11.96 GB/s H2D
- bound to node 1: 12.43 GB/s H2D

Four percent. The bus is the limit, so NUMA pinning is a small win and not worth the memory-pressure risk on node 1. The measurement saved me a day of pinning work.

## 5. Swap is a tail latency risk, not a current bottleneck

39 of 80 GiB of swap is in use, on NVMe files, including 3.8 GiB of the GPU server itself. But swap traffic is 30 to 400 KB/s and memory PSI is about 0.3%, so nothing is thrashing now. A swapped page in a request path costs an NVMe fault, which shows up in p99 and not in averages. `swapwho` lists the culprits.

## 6. The CPU is mostly idle and still a bottleneck

72 threads, 80% idle, load 9 to 10, IPC 1.38. The whole host looks fine. But the inference server pegs one core at 98% while the GPU is at 31 to 87% SM, and the search server pegs another. Averages hide single-thread saturation. Hypothesis, not yet measured: the GPU server is bound by CPU-side launch and sync, which an `nsys` timeline will show as gaps between kernels.

## What the method bought

Each finding came from a different resource: bus, power, memory, disk, CPU. Without the checklist the obvious guess would have been "the GPU is slow, tune kernels". The measurements say the bus and the power limit are the first two things to fix, and NUMA pinning is not. The aliases and the full list are in the dotfiles and in the previous post.
