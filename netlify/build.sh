#!/usr/bin/env bash
# Netlify build: the standalone Next.js app, both Linux builds of the Fiber node, and the hub config
# go into netlify/app (shipped with the server); static files go into netlify/public (the CDN).
set -euo pipefail
FNN_VERSION=v0.10.1
declare -A FNN_SHA256=(
  [x86_64]=a60206ba5f7056ba939cb889c9468f9892f9279c4e735ff3cdd555a692586bd7
  [aarch64]=015241859f52abfd3d3c3debb4081f879b97fca73700ec007488c1468e34e06b
)

npm ci --no-audit --no-fund
npx next build

rm -rf netlify/app netlify/public
mkdir -p netlify/app/bin netlify/public/_next
cp -r .next/standalone netlify/app/next
cp -r .next/static netlify/app/next/.next/static
cp -r .next/static netlify/public/_next/static
if [ -d public ]; then cp -r public/. netlify/app/next/public/ && cp -r public/. netlify/public/; fi
cp deploy/hub-config.yml netlify/app/hub-config.yml

for arch in x86_64 aarch64; do
  curl -fsSL -o /tmp/fnn.tgz "https://github.com/nervosnetwork/fiber/releases/download/${FNN_VERSION}/fnn_${FNN_VERSION}-${arch}-linux-portable.tar.gz"
  echo "${FNN_SHA256[$arch]}  /tmp/fnn.tgz" | sha256sum -c -
  tar -xzf /tmp/fnn.tgz -C /tmp fnn
  mv /tmp/fnn "netlify/app/bin/fnn-linux-${arch}"
  rm /tmp/fnn.tgz
done
du -sh netlify/app netlify/public
