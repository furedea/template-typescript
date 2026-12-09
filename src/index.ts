export function greeting(name: string): string {
  return `Hello, ${name}!`;
}

export function main(): void {
  console.log(greeting("world"));
}
