---
title: Free AI and Developer Tools
layout: page
comments: false
date: 2026-12-20 12:00:00
description: Free browser-based tools from How.nz for AI and ML engineers, including an LLM VRAM calculator and a CUDA compute capability lookup.
---

Small, fast tools that run entirely in your browser. No sign up, no tracking of what you type.

<div class="hownz-tools">
<a class="hownz-tool" href="/tools/llm-vram-calculator/"><strong>LLM VRAM Calculator</strong><span>How much GPU memory a model needs at FP16, FP8 or 4-bit, including KV cache for long context and LoRA or full fine-tuning. Shows which GPUs fit.</span></a>
<a class="hownz-tool" href="/tools/cuda-compute-capability/"><strong>CUDA Compute Capability Lookup</strong><span>Find the compute capability and sm_ target of any NVIDIA GPU, which precisions its tensor cores support, and the PyTorch wheel that ships kernels for it.</span></a>
</div>

## Related guides

- [RTX 5090 for Machine Learning](/2026/03/24/rtx-5090-for-machine-learning/): benchmarks and VRAM limits of NVIDIA's consumer flagship.
- [PyTorch CUDA Compute Capability](/2026/03/24/pytorch-cuda-compute-capability-guide/): why `torch.cuda.is_available()` is not enough on new GPUs.
- [Streaming LLM Responses](/2026/10/20/streaming-llm-responses-fast-ux/): make your AI app feel fast with server sent events.
