// Splits a stream of text chunks into lines without holding the whole file.

export async function* readLines(chunks: AsyncIterable<string>): AsyncGenerator<string> {
  let rest = ''
  for await (const chunk of chunks) {
    const text = rest + chunk
    let start = 0
    for (;;) {
      const nl = text.indexOf('\n', start)
      if (nl < 0) break
      yield text.charCodeAt(nl - 1) === 13 ? text.slice(start, nl - 1) : text.slice(start, nl)
      start = nl + 1
    }
    rest = text.slice(start)
  }
  if (rest) yield rest.endsWith('\r') ? rest.slice(0, -1) : rest
}
