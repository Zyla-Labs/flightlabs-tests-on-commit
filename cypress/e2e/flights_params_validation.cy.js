const { getFlightlabsApiKey } = require('../support/api');

describe('Flights endpoint - combinaciones de parametros', () => {
  const buildQuery = (params) => {
    const query = new URLSearchParams({ access_key: getFlightlabsApiKey() });

    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        query.set(key, String(value));
      }
    });

    return `/flights?${query.toString()}`;
  };

  const makeRequest = (params) =>
    cy.request({
      method: 'GET',
      url: buildQuery(params),
      failOnStatusCode: false,
      timeout: 30000
    });

  it('responde con estructura consistente para combinaciones validas', () => {
    const validCases = [
      { name: 'solo limit', params: { limit: 10 } },
      { name: 'airlineIata', params: { limit: 10, airlineIata: 'AA' } },
      { name: 'airlineIcao', params: { limit: 10, airlineIcao: 'AAL' } },
      { name: 'flightIata', params: { limit: 5, flightIata: 'AA100' } },
      { name: 'flightIcao', params: { limit: 5, flightIcao: 'AAL100' } },
      { name: 'flightNum', params: { limit: 5, flightNum: '100' } },
      { name: 'depIata + arrIata', params: { limit: 10, depIata: 'JFK', arrIata: 'LAX' } },
      { name: 'depIcao + arrIcao', params: { limit: 10, depIcao: 'KJFK', arrIcao: 'KLAX' } },
      { name: 'regNum', params: { limit: 5, regNum: 'N12345' } },
      { name: 'hex', params: { limit: 5, hex: 'aabbcc' } },
      { name: 'filtro compuesto', params: { limit: 10, airlineIata: 'AA', depIata: 'JFK' } }
    ];

    cy.wrap(validCases).each((testCase) => {
      makeRequest(testCase.params).then((response) => {
        if (response.status === 429) return;
        expect(response.status, `${testCase.name}: status`).to.eq(200);
        expect(response.body, `${testCase.name}: body`).to.be.an('object');
        expect(response.body).to.have.property('success');
        expect(response.body.success, `${testCase.name}: success`).to.be.a('boolean');
        expect(response.body).to.have.property('data');
        expect(response.body.data, `${testCase.name}: data`).to.be.an('array');

        if (response.body.data.length > 0) {
          const flight = response.body.data[0];
          expect(flight, `${testCase.name}: item[0]`).to.be.an('object');
          expect(flight).to.have.property('status');
          expect(flight).to.have.property('updated');
        }
      });
    });
  });
});
