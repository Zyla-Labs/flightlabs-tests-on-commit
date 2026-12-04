const { getFlightlabsApiKey } = require('../support/api');

describe('Flights by airline endpoint - validacion de airline_icao', () => {
  const ENDPOINT = '/flights-by-airline';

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

  const buildQuery = (params, { includeEmpty = false } = {}) => {
    const query = new URLSearchParams({ access_key: getFlightlabsApiKey() });

    Object.entries(params).forEach(([key, value]) => {
      if (value === undefined || value === null) return;
      if (!includeEmpty && value === '') return;
      query.set(key, String(value));
    });

    return `${ENDPOINT}?${query.toString()}`;
  };

  const makeRequest = (params, options = {}) =>
    cy.request({
      method: 'GET',
      url: buildQuery(params, options),
      failOnStatusCode: false,
      timeout: 60000
    });

  const getMessage = (body = {}) => {
    if (typeof body.message === 'string') return body.message;
    if (typeof body.error === 'string') return body.error;
    return '';
  };

  const assertValidFlightItem = (flight, label) => {
    expect(flight, `${label}: objeto`).to.be.an('object');
    expectedFlightFields.forEach((field) => {
      expect(flight, `${label}: campo ${field}`).to.have.property(field);
    });
  };

  describe('airline_icao valido', () => {
    const validCases = [
      { name: 'AZU (ejemplo doc)', params: { airline_icao: 'AZU' } },
      { name: 'AAL', params: { airline_icao: 'AAL' } },
      { name: 'DAL', params: { airline_icao: 'DAL' } },
      { name: 'GLO', params: { airline_icao: 'GLO' } }
    ];

    validCases.forEach((testCase) => {
      it(testCase.name, () => {
        makeRequest(testCase.params).then((response) => {
        if (response.status === 429) return;
          expect(response.status).to.eq(200);
          expect(response.body.success).to.eq(true);
          expect(response.body.data).to.be.an('array').and.not.be.empty;

          assertValidFlightItem(response.body.data[0], testCase.name);

          response.body.data.slice(0, 10).forEach((flight, index) => {
            expect(
              flight.airline_icao,
              `${testCase.name}: item[${index}] airline_icao`
            ).to.eq(testCase.params.airline_icao);
          });
        });
      });
    });
  });

  describe('airline_icao requerido', () => {
    it('sin airline_icao devuelve mensaje de parametros', () => {
      makeRequest({}).then((response) => {
        if (response.status === 429) return;
        expect(response.body.success).to.eq(false);
        expect(getMessage(response.body)).to.include('Please verify your parameters');
      });
    });

    it('airline_icao vacio', () => {
      makeRequest({ airline_icao: '' }, { includeEmpty: true }).then((response) => {
        if (response.status === 429) return;
        cy.log(`status=${response.status} msg=${getMessage(response.body)}`);
        expect(response.status).to.be.oneOf([400, 404, 422]);
      });
    });
  });

  describe('airline_icao invalido o ambiguo', () => {
    const invalidCases = [
      {
        name: 'codigo corto 2 chars',
        params: { airline_icao: 'AA' },
        issue: 'acepta codigo corto y devuelve vuelos de otras aerolineas'
      },
      {
        name: 'codigo largo 4 chars',
        params: { airline_icao: 'AAAA' },
        issue: 'formato invalido responde error generico 404'
      },
      {
        name: 'codigo numerico',
        params: { airline_icao: '123' },
        issue: 'formato invalido responde error generico 404'
      },
      {
        name: 'codigo inexistente',
        params: { airline_icao: 'ZZZ' },
        issue: 'sin vuelos responde error generico en lugar de no-results'
      },
      {
        name: 'codigo en minusculas',
        params: { airline_icao: 'azu' },
        expectedStatus: 200
      },
      {
        name: 'caracteres especiales',
        params: { airline_icao: '!!!' },
        issue: 'formato invalido responde error generico 404'
      }
    ];

    invalidCases.forEach((testCase) => {
      it(testCase.name, () => {
        makeRequest(testCase.params).then((response) => {
        if (response.status === 429) return;
          const body = response.body || {};
          const msg = getMessage(body);
          cy.log(`${testCase.name}: status=${response.status} msg=${msg} issue=${testCase.issue || ''}`);

          if (testCase.expectedStatus) {
            expect(response.status).to.eq(testCase.expectedStatus);
            expect(body.success).to.eq(true);
            expect(body.data).to.be.an('array');
            return;
          }

          if (testCase.issue.includes('codigo corto')) {
            expect(response.status).to.eq(200);
            if (Array.isArray(body.data)) {
              const mismatched = body.data.filter(
                (f) => f.airline_icao !== testCase.params.airline_icao
              );
              cy.log(
                `BUG: airline_icao=AA devolvio ${mismatched.length}/${body.data.length} vuelos de otras aerolineas`
              );
            }
            return;
          }

          if (testCase.issue.includes('error generico') || testCase.issue.includes('no-results')) {
            cy.log(`comportamiento actual: status=${response.status} msg=${msg}`);
            expect(response.status).to.be.oneOf([404, 400, 422]);
          }
        });
      });
    });
  });

  describe('parametros no documentados', () => {
    it('alias incorrecto airlineIcao (comportamiento actual)', () => {
      makeRequest({ airlineIcao: 'AZU' }).then((response) => {
        if (response.status === 429) return;
        cy.log(`status=${response.status} msg=${getMessage(response.body)}`);
        expect(response.status).to.eq(404);
      });
    });

    it('parametro desconocido con airline_icao valido (comportamiento actual)', () => {
      makeRequest({ airline_icao: 'AZU', notAParam: 'x1' }).then((response) => {
        if (response.status === 429) return;
        cy.log(`status=${response.status} dataLen=${response.body?.data?.length}`);
        expect(response.status).to.eq(200);
        expect(response.body.success).to.eq(true);
      });
    });
  });
});
