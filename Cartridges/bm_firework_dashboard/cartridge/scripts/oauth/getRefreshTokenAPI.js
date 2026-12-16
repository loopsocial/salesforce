'use strict';
var System = require('dw/system/System');
var Mac = require('dw/crypto/Mac');
var Encoding = require('dw/crypto/Encoding');
const ISML = require('dw/template/ISML');
importPackage(dw.system);
importPackage(dw.util);
/**
 * Get the user details and assign them points.
 */
function refreshTokenfun(getAccessTokenObj)
{
	 var accessTokenJSONObj = {};
	 accessTokenJSONObj.grant_type='refresh_token';
	 accessTokenJSONObj.refresh_token=getAccessTokenObj.refresh_token;
	 var fwclientsecret=getAccessTokenObj.clientSecret;
	 var fwclientid=getAccessTokenObj.clientId;
	 var shortCode=getAccessTokenObj.shortCode;
	 var fworganizationid=getAccessTokenObj.fworganizationid;
	/* API Includes */
	var Site = require('dw/system/Site');
	var restService = require('~/cartridge/scripts/init/oauthInit');
	var htmlError = '<div id="saErroroauthRegister">Something went wrong.</div>';
	var key =fwclientid + ":" + fwclientsecret;
	let token =Encoding.toBase64(Bytes(key));
	// Fresh instance: the job may make a second token call (client_credentials) in the same run.
	var service:Service =restService.createAccessTokenService();
	service.URL=service.URL.replace('{fireworkShortCode}',shortCode);
	service.URL += '/shopper/auth/v1/organizations/'+fworganizationid+'/oauth2/token';
    var result:Result = service.call({
		  'Method':"POST",
		  'token':token,
		  'requestJSON':accessTokenJSONObj
		});
	if (result.isOk()) {
		var htmlSuccess = result.getObject().toString();
		return htmlSuccess;
	} else {
		var errorResponse = { error: true, message: result.errorMessage || 'Refresh token request failed' };
		return JSON.stringify(errorResponse);
	}
}
module.exports = {
    refreshTokenfun: refreshTokenfun
};