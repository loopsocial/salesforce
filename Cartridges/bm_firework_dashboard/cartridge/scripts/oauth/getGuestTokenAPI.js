'use strict';
var Encoding = require('dw/crypto/Encoding');
var Bytes = require('dw/util/Bytes');

/**
 * Requests a new SLAS guest token with the client_credentials grant.
 * Used by the refresh job when the stored refresh token no longer works.
 * Only private SLAS clients can use this grant; a public client gets an error
 * response, which is returned to the caller like any other failure.
 *
 * @param {Object} getAccessTokenObj - clientId, clientSecret, shortCode, fworganizationid
 * @returns {string} The SLAS token response, or a JSON error object as a string
 */
function guestTokenFun(getAccessTokenObj) {
	var restService = require('~/cartridge/scripts/init/oauthInit');
	var token = Encoding.toBase64(new Bytes(getAccessTokenObj.clientId + ':' + getAccessTokenObj.clientSecret));
	// Fresh instance so the URL is built from the configured credential, not a previous call's URL.
	var service = restService.createAccessTokenService();
	service.URL = service.URL.replace('{fireworkShortCode}', getAccessTokenObj.shortCode);
	service.URL += '/shopper/auth/v1/organizations/' + getAccessTokenObj.fworganizationid + '/oauth2/token';
	var result = service.call({
		'Method': 'POST',
		'token': token,
		'requestJSON': {
			grant_type: 'client_credentials',
			// Required by SLAS for guest tokens.
			channel_id: dw.system.Site.current.ID
		}
	});
	if (result.isOk()) {
		return result.getObject().toString();
	}
	var errorResponse = { error: true, message: result.errorMessage || 'Guest token request failed' };
	return JSON.stringify(errorResponse);
}

module.exports = {
	guestTokenFun: guestTokenFun
};
