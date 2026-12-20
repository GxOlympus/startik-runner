import { readCup } from './tournament.mjs';

export function createCupStorage(key, getStorage, getLocks) {
  function read() {
    const value = getStorage().getItem(key);
    return readCup(value === null ? null : JSON.parse(value));
  }

  async function update(change) {
    function commit() {
      const result = change(read());
      if (result.accepted) getStorage().setItem(key, JSON.stringify(result.cup));
      return result;
    }

    const locks = getLocks();
    return locks ? locks.request(key, commit) : commit();
  }

  return { read, update };
}
