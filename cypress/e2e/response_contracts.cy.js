const { getFlightlabsApiKey } = require('../support/api')
const { assertMatchesContract } = require('../support/contract')

describe('Contrato de /flight', () => {
  it('mantiene los mismos campos y tipos', () => {
    cy.request({
      url: `/flight?access_key=${getFlightlabsApiKey()}&flight_number=LH811`,
      timeout: 90000
    }).then(({ status, body }) => {
      expect(status).to.eq(200)
      expect(body.success).to.eq(true)
      expect(body.data).to.be.an('array').and.not.be.empty

      cy.fixture('contracts/flight.json').then((contract) => {
        assertMatchesContract(body, contract.root, 'root')
        body.data.slice(0, 20).forEach((flight, index) => {
          assertMatchesContract(flight, contract.item, `data[${index}]`)
        })
      })
    })
  })
})

describe('Contrato de /advanced-flights-schedules', () => {
  it('mantiene los mismos campos y tipos', () => {
    cy.request({
      url: `/advanced-flights-schedules?access_key=${getFlightlabsApiKey()}&iataCode=LGA&type=departure`,
      timeout: 90000
    }).then(({ status, body }) => {
      expect(status).to.eq(200)
      expect(body.success).to.eq(true)
      expect(body.data).to.be.an('array').and.not.be.empty

      cy.fixture('contracts/advanced-flights-schedules.json').then((contract) => {
        assertMatchesContract(body, contract.root, 'root')
        body.data.slice(0, 20).forEach((flight, index) => {
          assertMatchesContract(flight, contract.item, `data[${index}]`)
          if (flight.flight_iata === null) {
            expect(flight.flight_icao, `data[${index}]: flight_iata es null`).to.be.a('string')
          }
        })
      })
    })
  })
})
