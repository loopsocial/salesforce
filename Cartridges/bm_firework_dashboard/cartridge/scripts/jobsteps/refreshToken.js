'use strict';
var Status = require('dw/system/Status');
const ISML = require('dw/template/ISML');
const Logger = require('dw/system/Logger');
var URLUtils = require('dw/web/URLUtils');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var Transaction = require('dw/system/Transaction');
var guard = require('~/cartridge/scripts/guard');
var CustomObjectModel = require('bm_firework_dashboard/cartridge/models/fwCustomObjectModel.js');
var PreferencesModel = require('bm_firework_dashboard/cartridge/models/fwPreferencesModel.js');

var slasLogger = Logger.getLogger('firework', 'RefreshToken');

/**
 * Parses the stored SLAS token object. It can be stored as a string, a
 * double-stringified string, or an object.
 *
 * @param {*} tokenData - Value of FireworkOauthCO.fireworkAccessTokenObject
 * @returns {Object|null} The token object, or null if it can't be parsed
 */
function parseStoredToken(tokenData) {
	try {
		var parsed = (typeof tokenData === 'string') ? JSON.parse(tokenData) : tokenData;
		if (typeof parsed === 'string') {
			parsed = JSON.parse(parsed);
		}
		return parsed || null;
	} catch (e) {
		return null;
	}
}

/**
 * @param {string} response - Raw SLAS token response
 * @returns {boolean} true if the response has an access token and no error
 */
function isValidTokenResponse(response) {
	try {
		var parsed = JSON.parse(response);
		return !!(parsed && !parsed.error && parsed.access_token);
	} catch (e) {
		return false;
	}
}

/**
 * The main function.
 *
 * @returns {dw.system.Status} The exit status for the job step
 */
var run = function run() {
		var preferencesModel = new PreferencesModel();
		var getFwConfigSetting=preferencesModel.getPreferences();
        var oauthCOObj = CustomObjectMgr.getCustomObject('FireworkOauthCO',dw.system.Site.current.ID);
        var FireworkCOObj = CustomObjectMgr.getCustomObject('FireworkCO',dw.system.Site.current.ID);
		 if(oauthCOObj != null && FireworkCOObj!=null)
		 {
			 		try {
						 //------------update refresh token for update graphQL data-------------//
						 var oauthRegisterData=JSON.parse(FireworkCOObj.custom.fireworkOauthData);
						 var fwTokenData = FireworkCOObj.custom.fireworkTokenData;
						 var oauthtokenData = (typeof fwTokenData === 'string') ? JSON.parse(fwTokenData) : fwTokenData;
						 var callBackJSONObj = {};
						 //-----------get refresh token and create new accesstoken-------------//
						 callBackJSONObj.client_id=oauthRegisterData.client_id;
						 callBackJSONObj.client_secret=oauthRegisterData.client_secret;
						 callBackJSONObj.redirect_Url=oauthRegisterData.redirect_uris[0];
						 callBackJSONObj.refresh_token=oauthtokenData.refresh_token;

						 try {
							    if(!empty(oauthtokenData.refresh_token))
								 {
									var callBackObj =require('~/cartridge/scripts/firework/oauthTokenAPI');
									var getcallBackResponse = callBackObj.oauthToken(callBackJSONObj);
									var getRefreshTokenResponse=JSON.parse(getcallBackResponse);
									
									// Check if Firework token refresh failed
									if (getRefreshTokenResponse.error || !getRefreshTokenResponse.access_token) {
										return new Status(Status.ERROR, 'ERROR', 'Firework token refresh failed: ' + JSON.stringify(getRefreshTokenResponse));
									}
									
									Transaction.begin();
									FireworkCOObj.custom.fireworkTokenData=getcallBackResponse;
									Transaction.commit();
								 }
								//---------------------------end--------------------------------------//
								//----------------------SCAPI (SLAS) token--------------------------//
								var getTokenJSONObj = {};
								getTokenJSONObj.clientSecret=oauthCOObj.custom.fireworkClientSecret;
								getTokenJSONObj.clientId=oauthCOObj.custom.fireworkClientId;
								getTokenJSONObj.shortCode=oauthCOObj.custom.fireworkShortCode;
								getTokenJSONObj.fworganizationid=oauthCOObj.custom.fireworkOrgId;

								var authTokenObjectData = parseStoredToken(oauthCOObj.custom.fireworkAccessTokenObject);
								var slasTokenResponse = null;
								var refreshError = 'No refresh_token found in stored data';

								// 1. Normal path: exchange the stored refresh token.
								if (authTokenObjectData && authTokenObjectData.refresh_token) {
									getTokenJSONObj.refresh_token=authTokenObjectData.refresh_token;
									var getrefreshTokenJobObj =require('~/cartridge/scripts/oauth/getRefreshTokenAPI');
									var getrefreshTokenJobResponse = getrefreshTokenJobObj.refreshTokenfun(getTokenJSONObj);
									if (isValidTokenResponse(getrefreshTokenJobResponse)) {
										slasTokenResponse = getrefreshTokenJobResponse;
									} else {
										refreshError = getrefreshTokenJobResponse;
									}
								}

								// 2. Fallback: get a new guest token with client_credentials. This works for private
								//    SLAS clients; a public client still needs a reconnect in Business Manager.
								if (!slasTokenResponse) {
									slasLogger.warn('SCAPI token refresh failed, requesting a new guest token with client_credentials. Refresh error: {0}', refreshError);
									var getGuestTokenObj =require('~/cartridge/scripts/oauth/getGuestTokenAPI');
									var getGuestTokenResponse = getGuestTokenObj.guestTokenFun(getTokenJSONObj);
									if (!isValidTokenResponse(getGuestTokenResponse)) {
										return new Status(Status.ERROR, 'ERROR', 'SCAPI token refresh failed: ' + refreshError + ' | client_credentials fallback failed: ' + getGuestTokenResponse);
									}
									slasTokenResponse = getGuestTokenResponse;
									slasLogger.warn('SCAPI guest token recovered with client_credentials.');
								}

								var slasTokenObj = JSON.parse(slasTokenResponse);
								Transaction.begin();
									oauthCOObj.custom.fireworkAccessTokenObject=slasTokenResponse;
									if (slasTokenObj.usid) {
										oauthCOObj.custom.fireworkUsId=slasTokenObj.usid;
									}
								Transaction.commit();
								//-----------------oauth data------------------------//
								var updateGraphQLForTokenDataObj =require('~/cartridge/scripts/oauth/updateGraphQLForTokenDataAPI');
								var updateGraphQLForTokenDataResponse = updateGraphQLForTokenDataObj.updateGraphQLForTokenData();
								
								if(updateGraphQLForTokenDataResponse.data)
									{
										return new Status(Status.OK, 'OK', 'App Configured successfully.'+JSON.stringify(updateGraphQLForTokenDataResponse));
									}
									else
									{
										return new Status(Status.ERROR, 'ERROR', JSON.stringify(updateGraphQLForTokenDataResponse));
									}
							}
							catch (error)
							{
								return new Status(Status.ERROR, 'ERROR', error);
							}
						}
						catch (error)
						{
							return new Status(Status.ERROR, 'ERROR', error);
						}
		 }
         else
         {
            return new Status(Status.ERROR, 'ERROR', 'Firework Oauth not Configure');
         }
};

exports.Run = run;