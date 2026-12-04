const { getFlightlabsApiKey } = require('../support/api');

describe('Airports by filter endpoint - validacion de parametros', () => {
  const ENDPOINT = '/airports-by-filter';

  const expectedAirportFields = [
    'name',
    'iata_code',
    'icao_code',
    'lat',
    'lng',
    'alt',
    'city',
    'city_code',
    'timezone',
    'country_code',
    'names',
    'runways',
    'departures',
    'connections',
    'is_major',
    'is_international',
    'website',
    'facebook',
    'twitter',
    'instagram',
    'linkedin'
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
      timeout: 90000
    });

  const getMessage = (body = {}) => {
    if (typeof body.message === 'string') return body.message;
    if (typeof body.error === 'string') return body.error;
    if (typeof body.data === 'string') return body.data;
    return '';
  };

  const assertValidAirportItem = (airport, label) => {
    expect(airport, `${label}: item`).to.be.an('object');
    expectedAirportFields.forEach((field) => {
      expect(airport, `${label}: campo ${field}`).to.have.property(field);
    });
  };

  describe('combinaciones validas', () => {
    const validCases = [
      { name: 'iata_code JFK', params: { iata_code: 'JFK' } },
      { name: 'icao_code KJFK', params: { icao_code: 'KJFK' } },
      { name: 'city_code NYC', params: { city_code: 'NYC' } },
      { name: 'country_code US', params: { country_code: 'US' }, allowLarge: true },
      { name: 'iata + country', params: { iata_code: 'JFK', country_code: 'US' } },
      {
        name: 'todos los filtros',
        params: { iata_code: 'JFK', icao_code: 'KJFK', city_code: 'NYC', country_code: 'US' }
      },
      { name: 'iata minusculas', params: { iata_code: 'jfk' } },
      { name: 'icao minusculas', params: { icao_code: 'kjfk' } },
      { name: 'country minusculas', params: { country_code: 'us' }, allowLarge: true }
    ];

    validCases.forEach((testCase) => {
      it(testCase.name, () => {
        makeRequest(testCase.params).then((response) => {
        if (response.status === 429) return;
          expect(response.status).to.eq(200);
          expect(response.body.success).to.eq(true);
          expect(response.body.data).to.be.an('array').and.not.be.empty;
          assertValidAirportItem(response.body.data[0], testCase.name);

          if (!testCase.allowLarge) {
            expect(response.body.data.length).to.be.lessThan(50);
          }
        });
      });
    });
  });

  describe('sin filtros / vacios', () => {
    it('sin ningun filtro', () => {
      makeRequest({}).then((response) => {
        if (response.status === 429) return;
        cy.log(`status=${response.status} msg=${getMessage(response.body)}`);
        expect(response.status).to.be.oneOf([400, 404, 422]);
      });
    });

    it('iata_code vacio', () => {
      makeRequest({ iata_code: '' }, { includeEmpty: true }).then((response) => {
        if (response.status === 429) return;
        cy.log(`status=${response.status} msg=${getMessage(response.body)}`);
        expect(response.status).to.be.oneOf([400, 404, 422]);
      });
    });
  });

  describe('formatos invalidos', () => {
    const invalidCases = [
      { name: 'iata_code 4 chars', params: { iata_code: 'ZZZZ' } },
      { name: 'iata_code 2 chars', params: { iata_code: 'JF' } },
      { name: 'iata_code numerico', params: { iata_code: '123' } },
      { name: 'icao_code corto', params: { icao_code: 'KJF' } },
      { name: 'icao_code largo', params: { icao_code: 'KJFKX' } },
      { name: 'city_code 2 chars', params: { city_code: 'NY' } },
      { name: 'country_code 3 chars', params: { country_code: 'USA' } },
      { name: 'country_code 1 char', params: { country_code: 'U' } }
    ];

    invalidCases.forEach((testCase) => {
      it(testCase.name, () => {
        makeRequest(testCase.params).then((response) => {
        if (response.status === 429) return;
          cy.log(`status=${response.status} msg=${getMessage(response.body)}`);
          // Ideal: 400/422 de formato. Actual: suele ser 404 no-data.
          expect(response.status).to.be.oneOf([400, 404, 422]);
        });
      });
    });
  });

  describe('sin resultados / filtros conflictivos', () => {
    const emptyCases = [
      { name: 'iata inexistente ZZZ', params: { iata_code: 'ZZZ' } },
      { name: 'city inexistente ZZZ', params: { city_code: 'ZZZ' } },
      { name: 'country inexistente XX', params: { country_code: 'XX' } },
      {
        name: 'filtros conflictivos JFK + EGLL',
        params: { iata_code: 'JFK', icao_code: 'EGLL' }
      }
    ];

    emptyCases.forEach((testCase) => {
      it(testCase.name, () => {
        makeRequest(testCase.params).then((response) => {
        if (response.status === 429) return;
          cy.log(
            `${testCase.name}: status=${response.status} dataType=${typeof response.body?.data} msg=${getMessage(response.body)}`
          );
          expect(response.status).to.be.oneOf([200, 404]);
        });
      });
    });
  });

  describe('parametros no documentados', () => {
    it('alias incorrecto iataCode', () => {
      makeRequest({ iataCode: 'JFK' }).then((response) => {
        if (response.status === 429) return;
        cy.log(`status=${response.status} msg=${getMessage(response.body)}`);
        expect(response.status).to.be.oneOf([400, 404, 422]);
      });
    });

    it('parametro desconocido con filtro valido', () => {
      makeRequest({ iata_code: 'JFK', notAParam: 'x1' }).then((response) => {
        if (response.status === 429) return;
        expect(response.status).to.eq(200);
        expect(response.body.success).to.eq(true);
        expect(response.body.data).to.be.an('array').and.not.be.empty;
      });
    });
  });
});
