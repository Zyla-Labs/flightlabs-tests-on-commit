const { getFlightlabsApiKey } = require('../support/api');

describe('Flights with call sign endpoint - combinaciones de parametros', () => {
  const ENDPOINT = '/flights-with-call-sign';

  const buildQuery = (params) => {
    const query = new URLSearchParams({ access_key: getFlightlabsApiKey() });

    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.set(key, String(value));
      }
    });

    return `${ENDPOINT}?${query.toString()}`;
  };

  const makeRequest = (params) =>
    cy.request({
      method: 'GET',
      url: buildQuery(params),
      failOnStatusCode: false,
      timeout: 30000
    });

  const expectedFlightFields = [
    'id',
    'icao_24bit',
    'latitude',
    'longitude',
    'heading',
    'altitude',
    'ground_speed',
    'squawk',
    'aircraft_code',
    'registration',
    'time',
    'origin_airport_iata',
    'destination_airport_iata',
    'number',
    'airline_iata',
    'on_ground',
    'vertical_speed',
    'callsign',
    'airline_icao'
  ];

  it('responde con estructura consistente para combinaciones validas', () => {
    const validCases = [
      { name: 'solo callsign', params: { callsign: 'AAL73' } },
      { name: 'solo airline_icao', params: { airline_icao: 'AAL' } },
      { name: 'callsign + airline_icao', params: { callsign: 'AAL73', airline_icao: 'AAL' } },
      { name: 'sin filtros', params: {} },
      { name: 'airline_icao DAL', params: { airline_icao: 'DAL' } }
    ];

    cy.wrap(validCases).each((testCase) => {
      makeRequest(testCase.params).then((response) => {
        if (response.status === 429) return;
        const allowsInactive = Object.prototype.hasOwnProperty.call(testCase.params, 'callsign');
        if (allowsInactive) {
          expect(response.status, `${testCase.name}: status`).to.be.oneOf([200, 404]);
        } else {
          expect(response.status, `${testCase.name}: status`).to.eq(200);
        }

        if (response.status === 404) {
          expect(response.body.success, `${testCase.name}: success`).to.eq(false);
          expect(response.body.message).to.eq(
            'No active flight found for the given filter. Try another callsign or airline_icao.'
          );
          return;
        }

        expect(response.body, `${testCase.name}: body`).to.be.an('object');
        expect(response.body).to.have.property('success');
        expect(response.body.success, `${testCase.name}: success`).to.be.a('boolean');
        expect(response.body).to.have.property('data');
        expect(response.body.data, `${testCase.name}: data`).to.be.an('array');

        if (response.body.data.length > 0) {
          const flight = response.body.data[0];
          expect(flight, `${testCase.name}: item[0]`).to.be.an('object');

          expectedFlightFields.forEach((field) => {
            expect(flight, `${testCase.name}: campo ${field}`).to.have.property(field);
          });
        }
      });
    });
  });

  it('callsign UAL1234', () => {
    makeRequest({ callsign: 'UAL1234' }).then((response) => {
        if (response.status === 429) return;
      expect(response.status).to.be.oneOf([200, 404]);

      if (response.status === 404) {
        expect(response.body.success).to.eq(false);
        expect(response.body.message).to.be.a('string').and.not.be.empty;
        return;
      }

      expect(response.body.success).to.eq(true);
      expect(response.body.data).to.be.an('array');
    });
  });
});
