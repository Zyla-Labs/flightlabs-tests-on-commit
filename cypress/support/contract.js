// "string", "number", "boolean", "null", "array" u "object".
// El contrato puede listar uniones: "string|null", "number|absent".
const typeOf = (value) => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value)

const shapeOf = (obj) =>
  Object.fromEntries(Object.entries(obj).map(([key, value]) => [key, typeOf(value)]))

const allowedTypes = (expected) => expected.split('|')

const assertMatchesContract = (actualObj, contract, label) => {
  const actual = shapeOf(actualObj)

  Object.keys(actual).forEach((key) => {
    expect(contract, `${label}: campo extra "${key}"`).to.have.property(key)
    expect(
      allowedTypes(contract[key]),
      `${label}: "${key}" es ${actual[key]}, contrato ${contract[key]}`
    ).to.include(actual[key])
  })

  Object.entries(contract).forEach(([key, expected]) => {
    const allowed = allowedTypes(expected)
    if (!Object.prototype.hasOwnProperty.call(actualObj, key)) {
      expect(allowed, `${label}: falta "${key}"`).to.include('absent')
      return
    }

    expect(
      allowed,
      `${label}: "${key}" es ${typeOf(actualObj[key])}, contrato ${expected}`
    ).to.include(typeOf(actualObj[key]))
  })
}

module.exports = { typeOf, shapeOf, assertMatchesContract }
