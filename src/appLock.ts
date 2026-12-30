// Web and desktop have no app lock: the browser or computer account protects the data.
export async function lockAvailable(): Promise<boolean> {
  return false;
}

export async function unlock(): Promise<boolean> {
  return true;
}
