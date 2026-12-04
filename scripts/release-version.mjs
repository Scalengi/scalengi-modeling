const releaseVersion =
  /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-alpha\.(?:0|[1-9]\d*))?$/;

export function assertReleaseVersion(version) {
  if (typeof version !== "string" || !releaseVersion.test(version)) {
    throw new Error(`Version de publication invalide : ${String(version)}`);
  }
  return version;
}
