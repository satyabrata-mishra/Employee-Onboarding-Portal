const cds = require('@sap/cds');

module.exports = cds.service.impl(async function () {
  const {
    Departments,
    DocumentTypes,
    AssetTypes,
    Designations,
    Locations,
    Countries
  } = this.entities;

  const LOG = cds.log('master-data-service');

  /**
   * Checks if the entity is available in this service.
   *
   * This protects us from runtime errors if the CDS projection
   * is renamed or not loaded correctly.
   */
  function ensureEntity(req, entity, entityName) {
    if (!entity) {
      LOG.error(`${entityName} entity is not available in MasterDataService.`);
      return req.reject(500, `${entityName} entity is not available in MasterDataService.`);
    }
  }

  /**
   * Reads all records from a master data entity.
   *
   * Used mainly for Department because the current Department
   * schema does not have active/sortOrder fields.
   */
  async function readAll(req, entity, entityName) {
    ensureEntity(req, entity, entityName);

    const tx = cds.tx(req);

    return tx.run(
      SELECT
        .from(entity)
        .orderBy('name asc')
    );
  }

  /**
   * Reads only active records from a master data entity.
   *
   * Expected columns:
   * - active
   * - sortOrder
   * - name
   */
  async function readActive(req, entity, entityName) {
    ensureEntity(req, entity, entityName);

    const tx = cds.tx(req);

    return tx.run(
      SELECT
        .from(entity)
        .where({ active: true })
        .orderBy('sortOrder asc', 'name asc')
    );
  }

  /**
   * Optional helper to normalize boolean active values.
   *
   * Some payloads/tools may send active as string.
   * This keeps CREATE/UPDATE consistent if later write access is enabled.
   */
  function normalizeBoolean(value) {
    if (value === true || value === false) {
      return value;
    }

    if (value === 'true') {
      return true;
    }

    if (value === 'false') {
      return false;
    }

    return value;
  }

  /**
   * Optional helper for normalizing master data code.
   *
   * Example:
   * "id proof" -> "ID_PROOF"
   */
  function normalizeCode(code) {
    if (!code) {
      return code;
    }

    return String(code)
      .trim()
      .replace(/\s+/g, '_')
      .replace(/-/g, '_')
      .toUpperCase();
  }

  /**
   * Optional validation for master data records.
   *
   * Even though these entities are @readonly in CDS,
   * this is useful if @readonly is removed later for admin maintenance.
   */
  function validateMasterDataPayload(req, entityLabel) {
    const data = req.data;

    if (data.code !== undefined) {
      data.code = normalizeCode(data.code);
    }

    if (data.name !== undefined) {
      data.name = String(data.name).trim();
    }

    if (data.description !== undefined && data.description !== null) {
      data.description = String(data.description).trim();
    }

    if (data.active !== undefined) {
      data.active = normalizeBoolean(data.active);
    }

    if (!data.code) {
      return req.reject(400, `${entityLabel} code is required.`);
    }

    if (!data.name) {
      return req.reject(400, `${entityLabel} name is required.`);
    }

    if (data.sortOrder !== undefined && data.sortOrder !== null) {
      const sortOrder = Number(data.sortOrder);

      if (Number.isNaN(sortOrder)) {
        return req.reject(400, `${entityLabel} sortOrder must be a number.`);
      }

      data.sortOrder = sortOrder;
    }
  }

  /**
   * Optional validation for update payload.
   */
  function validateMasterDataUpdatePayload(req, entityLabel) {
    const data = req.data;

    if (data.code !== undefined) {
      data.code = normalizeCode(data.code);
    }

    if (data.name !== undefined && data.name !== null) {
      data.name = String(data.name).trim();

      if (!data.name) {
        return req.reject(400, `${entityLabel} name cannot be empty.`);
      }
    }

    if (data.description !== undefined && data.description !== null) {
      data.description = String(data.description).trim();
    }

    if (data.active !== undefined) {
      data.active = normalizeBoolean(data.active);
    }

    if (data.sortOrder !== undefined && data.sortOrder !== null) {
      const sortOrder = Number(data.sortOrder);

      if (Number.isNaN(sortOrder)) {
        return req.reject(400, `${entityLabel} sortOrder must be a number.`);
      }

      data.sortOrder = sortOrder;
    }
  }

  /**
   * Generic duplicate check for code-based master data.
   *
   * This will be useful only if write operations are enabled later.
   */
  async function checkDuplicateCode(req, entity, entityName) {
    const data = req.data;

    if (!data.code) {
      return;
    }

    const tx = cds.tx(req);

    const existing = await tx.run(
      SELECT.one
        .from(entity)
        .columns('code')
        .where({ code: data.code })
    );

    if (existing) {
      return req.reject(409, `${entityName} with code ${data.code} already exists.`);
    }
  }

  /**
   * ------------------------------------------------------------------
   * READ convenience function handlers
   * ------------------------------------------------------------------
   */

  /**
   * GET ActiveDepartments()
   *
   * Department currently does not have active/sortOrder columns.
   * Therefore, all departments are returned sorted by name.
   */
  this.on('ActiveDepartments', async req => {
    return readAll(req, Departments, 'Departments');
  });

  /**
   * GET ActiveDocumentTypes()
   *
   * Returns only active document types.
   */
  this.on('ActiveDocumentTypes', async req => {
    return readActive(req, DocumentTypes, 'DocumentTypes');
  });

  /**
   * GET ActiveAssetTypes()
   *
   * Returns only active asset types.
   */
  this.on('ActiveAssetTypes', async req => {
    return readActive(req, AssetTypes, 'AssetTypes');
  });

  /**
   * GET ActiveDesignations()
   *
   * Returns only active designations.
   */
  this.on('ActiveDesignations', async req => {
    return readActive(req, Designations, 'Designations');
  });

  /**
   * GET ActiveLocations()
   *
   * Returns only active locations.
   */
  this.on('ActiveLocations', async req => {
    return readActive(req, Locations, 'Locations');
  });

  /**
   * GET ActiveCountries()
   *
   * Returns only active countries.
   */
  this.on('ActiveCountries', async req => {
    return readActive(req, Countries, 'Countries');
  });

  /**
   * ------------------------------------------------------------------
   * Optional CREATE/UPDATE validations
   *
   * Note:
   * These projections are currently marked @readonly in CDS, so CREATE,
   * UPDATE, DELETE will normally be blocked.
   *
   * Keeping these handlers here is harmless and future-ready.
   * If later we create an AdminMasterDataService with write access,
   * this validation logic can be reused.
   * ------------------------------------------------------------------
   */

  this.before('CREATE', 'DocumentTypes', async req => {
    validateMasterDataPayload(req, 'Document Type');
    await checkDuplicateCode(req, DocumentTypes, 'Document Type');
  });

  this.before('UPDATE', 'DocumentTypes', req => {
    validateMasterDataUpdatePayload(req, 'Document Type');
  });

  this.before('CREATE', 'AssetTypes', async req => {
    validateMasterDataPayload(req, 'Asset Type');
    await checkDuplicateCode(req, AssetTypes, 'Asset Type');
  });

  this.before('UPDATE', 'AssetTypes', req => {
    validateMasterDataUpdatePayload(req, 'Asset Type');
  });

  this.before('CREATE', 'Designations', async req => {
    validateMasterDataPayload(req, 'Designation');
    await checkDuplicateCode(req, Designations, 'Designation');
  });

  this.before('UPDATE', 'Designations', req => {
    validateMasterDataUpdatePayload(req, 'Designation');
  });

  this.before('CREATE', 'Locations', async req => {
    validateMasterDataPayload(req, 'Location');
    await checkDuplicateCode(req, Locations, 'Location');
  });

  this.before('UPDATE', 'Locations', req => {
    validateMasterDataUpdatePayload(req, 'Location');
  });

  this.before('CREATE', 'Countries', async req => {
    validateMasterDataPayload(req, 'Country');
    await checkDuplicateCode(req, Countries, 'Country');
  });

  this.before('UPDATE', 'Countries', req => {
    validateMasterDataUpdatePayload(req, 'Country');
  });

  /**
   * ------------------------------------------------------------------
   * Optional READ handlers
   *
   * These are not strictly required because CAP automatically handles
   * READ for projected entities. But keeping these after-handlers gives
   * us a clean place to add logging or post-processing later.
   * ------------------------------------------------------------------
   */

  this.after('READ', 'Departments', data => {
    LOG.debug(`Departments read successfully.`);
    return data;
  });

  this.after('READ', 'DocumentTypes', data => {
    LOG.debug(`DocumentTypes read successfully.`);
    return data;
  });

  this.after('READ', 'AssetTypes', data => {
    LOG.debug(`AssetTypes read successfully.`);
    return data;
  });

  this.after('READ', 'Designations', data => {
    LOG.debug(`Designations read successfully.`);
    return data;
  });

  this.after('READ', 'Locations', data => {
    LOG.debug(`Locations read successfully.`);
    return data;
  });

  this.after('READ', 'Countries', data => {
    LOG.debug(`Countries read successfully.`);
    return data;
  });
});