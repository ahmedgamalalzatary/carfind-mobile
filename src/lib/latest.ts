/** The newest value of something a long-lived object reads later (a native stream or recorder). */
export class Latest<T> {
  constructor(private value: T) {}
  get(): T {
    return this.value;
  }
  set(value: T): void {
    this.value = value;
  }
}
