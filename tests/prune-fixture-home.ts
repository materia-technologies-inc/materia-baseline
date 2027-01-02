/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 */

/** @fileoverview A CI runner's home directory with superseded tools in it, laid out as a real one was when its disk filled. */

import { mkdir, writeFile } from 'node:fs/promises';

import type { PruneInputs } from '../baseline/scripts/bootstrap-environment/prune-superseded-toolchains.ts';

export const PINNED_SDKS = ['10.0.401', '11.0.100-rc.1.26425.128'];

export const RC1 = '11.0.0-rc.1.26425.128';
export const PREVIEW6 = '11.0.0-preview.6.26359.104';
export const PREVIEW7 = '11.0.0-preview.7.26381.103';

async function file(path: string, content = 'x'): Promise<void> {
  await mkdir(path.slice(0, path.lastIndexOf('/')), { recursive: true });
  await writeFile(path, content);
}

function props(runtime: string, aspnet: string): string {
  return `<Project>
  <PropertyGroup>
    <BundledNETCoreAppPackageVersion>${runtime}</BundledNETCoreAppPackageVersion>
  </PropertyGroup>
  <ItemGroup>
    <KnownFrameworkReference Include="Microsoft.NETCore.App" LatestRuntimeFrameworkVersion="${runtime}" TargetingPackVersion="${runtime}" />
    <KnownFrameworkReference Include="Microsoft.AspNetCore.App" LatestRuntimeFrameworkVersion="${aspnet}" TargetingPackVersion="${aspnet}" />
    <KnownFrameworkReference Include="Microsoft.Windows.SDK.NET.Ref" TargetingPackVersion="10.0.26100.57" />
  </ItemGroup>
</Project>
`;
}

const BROWSERS_JSON = JSON.stringify({
  browsers: [
    { name: 'chromium', revision: '1228' },
    { name: 'chromium-headless-shell', revision: '1228' },
    { name: 'firefox', revision: '1532' },
    { name: 'webkit', revision: '2311', revisionOverrides: { 'ubuntu20.04-arm64': '2092' } },
    { name: 'ffmpeg', revision: '1011' },
  ],
});

/** Builds the home under `root` and returns the inputs that point the prune at it. */
export async function buildRunnerHome(root: string): Promise<PruneInputs> {
  const home = `${root}/home/runner`;
  const dotnet = `${home}/.dotnet`;
  const repo = `${root}/repo`;

  await file(`${dotnet}/dotnet`);
  await file(`${dotnet}/sdk/10.0.401/Microsoft.NETCoreSdk.BundledVersions.props`, props('10.0.12', '10.0.12'));
  await file(`${dotnet}/sdk/10.0.401/dotnet.runtimeconfig.json`, '{"runtimeOptions":{"framework":{"version":"10.0.12"}}}');
  await file(`${dotnet}/sdk/11.0.100-rc.1.26425.128/Microsoft.NETCoreSdk.BundledVersions.props`, props(RC1, RC1));
  for (const framework of ['Microsoft.NETCore.App', 'Microsoft.AspNetCore.App']) {
    for (const version of ['10.0.12', PREVIEW6, PREVIEW7, RC1]) await file(`${dotnet}/shared/${framework}/${version}/lib.so`);
  }
  for (const version of ['10.0.12', PREVIEW6, PREVIEW7, RC1]) await file(`${dotnet}/packs/Microsoft.NETCore.App.Ref/${version}/ref.dll`);

  // Workload packs and their install records (pack/version/feature band).
  const records = `${dotnet}/metadata/workloads/InstalledPacks/v1`;
  for (const [version, band] of [[PREVIEW6, '11.0.100-preview.6'], [PREVIEW7, '11.0.100-preview.7'], [RC1, '11.0.100-rc.1']] as const) {
    await file(`${dotnet}/packs/Microsoft.NETCore.App.Runtime.Mono.browser-wasm/${version}/runtime.wasm`);
    await file(`${records}/Microsoft.NETCore.App.Runtime.Mono.browser-wasm/${version}/${band}`, '{}');
  }
  await file(`${dotnet}/packs/Microsoft.NET.Runtime.Emscripten.3.1.56.Sdk.linux-arm64/10.0.12/emcc`);
  await file(`${records}/Microsoft.NET.Runtime.Emscripten.3.1.56.Sdk.linux-arm64/10.0.12/10.0.400`, '{}');

  // Never pruned: the rc.1 SDK resolves some manifests from the preview 6 band.
  await file(`${dotnet}/sdk-manifests/11.0.100-preview.6/microsoft.net.sdk.android/37.0.0-preview.6.59/WorkloadManifest.json`, '{}');
  await file(`${dotnet}/host/fxr/${RC1}/libhostfxr.so`);

  // Playwright: the pinned 1.61.1 set, an older set, and a directory no browser family owns.
  const browsers = `${home}/.cache/ms-playwright`;
  for (const dir of ['chromium-1228', 'chromium_headless_shell-1228', 'firefox-1532', 'webkit-2311', 'ffmpeg-1011']) await file(`${browsers}/${dir}/INSTALLATION_COMPLETE`);
  for (const dir of ['chromium-1200', 'chromium_headless_shell-1200', 'firefox-1509', 'webkit-2248']) await file(`${browsers}/${dir}/INSTALLATION_COMPLETE`);
  await file(`${browsers}/mystery_tool-42/INSTALLATION_COMPLETE`);
  const core = `${repo}/node_modules/.pnpm/playwright-core@1.61.1/node_modules/playwright-core`;
  await file(`${core}/package.json`, '{"name":"playwright-core","version":"1.61.1"}');
  await file(`${core}/browsers.json`, BROWSERS_JSON);
  await file(`${browsers}/.links/0ce994dbaf3c0c2b18461e6935d6608853c01dbb`, core);
  // A link whose package was deleted with an old workspace proves nothing.
  await file(`${browsers}/.links/1d72f6d504d398332250c1547d71af76201056f1`, `${root}/gone/playwright-core`);
  await file(`${repo}/pnpm-lock.yaml`, "lockfileVersion: '9.0'\n\npackages:\n\n  playwright-core@1.61.1:\n    resolution: {integrity: sha512-x}\n");

  return {
    home,
    platform: 'linux',
    dotnetSdks: [...PINNED_SDKS],
    dotnetRoot: dotnet,
    repoRoot: repo,
    playwrightBrowsersPath: browsers,
  };
}
