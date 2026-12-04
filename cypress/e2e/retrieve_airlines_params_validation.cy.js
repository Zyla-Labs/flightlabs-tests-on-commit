const { getFlightlabsApiKey } = require('../support/api');

describe('Retrieve airlines endpoint - validacion de parametros', () => {
  const ENDPOINT = '/airlines';

  const expectedAirlineFields = [
    'name',
    'country_code',
    'iata_code',
    'iata_prefix',
    'iata_accounting',
    'icao_code',
    'callsign',
    'is_international',
    'iosa_registered',
    'iosa_expiry',
    'is_passenger',
    'is_cargo',
    'is_scheduled',
    'total_aircrafts',
    'average_fleet_age',
    'accidents_last_5y',
    'crashes_last_5y',
    'website',
    'twitter',
    'facebook',
    'instagram',
    'linkedin',
    'airline_logo'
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
      timeout: 120000
    });

  const getMessage = (body = {}) => {
    if (typeof body.message === 'string') return body.message;
    if (typeof body.error === 'string') return body.error;
    if (typeof body.data === 'string') return body.data;
    return '';
  };

  const assertValidAirlineItem = (airline, label, { requireLogo = true } = {}) => {
    expect(airline, `${label}: item`).to.be.an('object');
    expectedAirlineFields.forEach((field) => {
      if (!requireLogo && field === 'airline_logo') return;
      expect(airline, `${label}: campo ${field}`).to.have.property(field);
    });
  };

  describe('combinaciones validas', () => {
    const validCases = [
      { name: 'codeIataAirline AA', params: { codeIataAirline: 'AA' } },
      { name: 'codeIso2Country US', params: { codeIso2Country: 'US' }, allowLarge: true },
      {
        name: 'codeIataAirline + codeIso2Country',
        params: { codeIataAirline: 'AA', codeIso2Country: 'US' }
      },
      { name: 'iata minusculas', params: { codeIataAirline: 'aa' } },
      { name: 'country minusculas', params: { codeIso2Country: 'us' }, allowLarge: true },
      { name: 'sin filtros (lista completa)', params: {}, allowLarge: true }
    ];

    validCases.forEach((testCase) => {
      it(testCase.name, () => {
        makeRequest(testCase.params).then((response) => {
        if (response.status === 429) return;
          expect(response.status).to.eq(200);
          expect(response.body.success).to.eq(true);
          expect(response.body.data).to.be.an('array').and.not.be.empty;

          if (testCase.allowLarge) {
            expect(response.body.data[0]).to.have.property('name');
            expect(response.body.data[0]).to.have.property('country_code');
          } else {
            assertValidAirlineItem(response.body.data[0], testCase.name);
          }

          if (testCase.params.codeIataAirline) {
            const expectedIata = testCase.params.codeIataAirline.toUpperCase();
            response.body.data.forEach((airline, index) => {
              expect(
                airline.iata_code,
                `${testCase.name}: item[${index}] iata_code`
              ).to.eq(expectedIata);
            });
          }

          if (!testCase.allowLarge) {
            expect(response.body.data.length).to.be.lessThan(50);
          }
        });
      });
    });
  });

  describe('calidad de datos por filtro', () => {
    it('AA devuelve todos los campos documentados con airline_logo', () => {
      makeRequest({ codeIataAirline: 'AA' }).then((response) => {
        if (response.status === 429) return;
        assertValidAirlineItem(response.body.data[0], 'AA');
        expect(response.body.data[0].airline_logo).to.be.a('string').and.not.be.empty;
      });
    });

    it('US incluye airline_logo en todas las aerolineas', () => {
      makeRequest({ codeIso2Country: 'US' }).then((response) => {
        if (response.status === 429) return;
        const withoutLogo = response.body.data.filter((airline) => !('airline_logo' in airline));
        cy.log(`US sin airline_logo: ${withoutLogo.length}/${response.body.data.length}`);
        expect(withoutLogo.length).to.eq(0);
      });
    });
  });

  describe('filtros vacios', () => {
    it('codeIataAirline vacio', () => {
      makeRequest({ codeIataAirline: '' }, { includeEmpty: true }).then((response) => {
        if (response.status === 429) return;
        expect(response.status).to.eq(400);
        expect(response.body.success).to.eq(false);
        expect(getMessage(response.body)).to.eq('codeIataAirline cannot be empty when provided');
      });
    });

    it('codeIso2Country vacio', () => {
      makeRequest({ codeIso2Country: '' }, { includeEmpty: true }).then((response) => {
        if (response.status === 429) return;
        expect(response.status).to.eq(400);
        expect(response.body.success).to.eq(false);
        expect(getMessage(response.body)).to.eq('codeIso2Country cannot be empty when provided');
      });
    });
  });

  describe('formatos invalidos', () => {
    const invalidCases = [
      { name: 'iata 4 chars', params: { codeIataAirline: 'ZZZZ' } },
      { name: 'iata numerico', params: { codeIataAirline: '123' } },
      { name: 'country 3 chars', params: { codeIso2Country: 'USA' } },
      { name: 'country 1 char', params: { codeIso2Country: 'U' } },
      { name: 'icao en campo iata (AAL)', params: { codeIataAirline: 'AAL' } }
    ];

    invalidCases.forEach((testCase) => {
      it(testCase.name, () => {
        makeRequest(testCase.params).then((response) => {
        if (response.status === 429) return;
          cy.log(`status=${response.status} msg=${getMessage(response.body)}`);
          expect(response.status).to.be.oneOf([400, 404, 422]);
        });
      });
    });
  });

  describe('sin resultados / filtros conflictivos', () => {
    const emptyCases = [
      { name: 'iata inexistente ZZ', params: { codeIataAirline: 'ZZ' } },
      { name: 'country inexistente XX', params: { codeIso2Country: 'XX' } },
      {
        name: 'filtros conflictivos AA + BR',
        params: { codeIataAirline: 'AA', codeIso2Country: 'BR' },
        expectedStatus: 400,
        expectedMsg: 'No airline matches both codeIataAirline and codeIso2Country'
      }
    ];

    emptyCases.forEach((testCase) => {
      it(testCase.name, () => {
        makeRequest(testCase.params).then((response) => {
        if (response.status === 429) return;
          cy.log(
            `${testCase.name}: status=${response.status} dataType=${typeof response.body?.data} msg=${getMessage(response.body)}`
          );
          if (testCase.expectedStatus) {
            expect(response.status).to.eq(testCase.expectedStatus);
            expect(getMessage(response.body)).to.eq(testCase.expectedMsg);
            return;
          }
          expect(response.status).to.be.oneOf([200, 404]);
        });
      });
    });
  });

  describe('ambiguedad iata corto', () => {
    it('iata 1 char', () => {
      makeRequest({ codeIataAirline: 'A' }).then((response) => {
        if (response.status === 429) return;
        expect(response.status).to.eq(400);
        expect(response.body.success).to.eq(false);
        expect(getMessage(response.body)).to.eq('codeIataAirline must be a 2-character IATA code');
      });
    });
  });

  describe('country UK vs GB', () => {
    it('UK y GB devuelven la misma cantidad', () => {
      makeRequest({ codeIso2Country: 'UK' }).then((ukResponse) => {
        if (ukResponse.status === 429) return;
        expect(ukResponse.status).to.eq(200);
        expect(ukResponse.body.data).to.be.an('array').and.not.be.empty;

        makeRequest({ codeIso2Country: 'GB' }).then((gbResponse) => {
        if (gbResponse.status === 429) return;
          expect(gbResponse.status).to.eq(200);
          expect(gbResponse.body.data).to.be.an('array').and.not.be.empty;
          cy.log(`UK=${ukResponse.body.data.length} GB=${gbResponse.body.data.length}`);
          expect(ukResponse.body.data.length).to.eq(gbResponse.body.data.length);
        });
      });
    });
  });

  describe('parametros no documentados', () => {
    it('alias incorrecto iata_code', () => {
      makeRequest({ iata_code: 'AA' }).then((response) => {
        if (response.status === 429) return;
        expect(response.status).to.eq(400);
        expect(response.body.success).to.eq(false);
        expect(getMessage(response.body)).to.eq(
          'Unknown query parameter: iata_code. Did you mean codeIataAirline?'
        );
      });
    });

    it('alias incorrecto code_iata_airline', () => {
      makeRequest({ code_iata_airline: 'AA' }).then((response) => {
        if (response.status === 429) return;
        expect(response.status).to.eq(400);
        expect(response.body.success).to.eq(false);
        expect(getMessage(response.body)).to.eq('Unknown query parameter: code_iata_airline');
      });
    });

    it('parametro desconocido con filtro valido', () => {
      makeRequest({ codeIataAirline: 'AA', notAParam: 'x1' }).then((response) => {
        if (response.status === 429) return;
        expect(response.status).to.eq(400);
        expect(response.body.success).to.eq(false);
        expect(getMessage(response.body)).to.eq('Unknown query parameter: notAParam');
      });
    });
  });
});
