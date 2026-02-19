var s_stDevAttr = null;
var bPreview = false, bStreamType = 0;
var s_stStreamName = null;
var g_Wfs = null, g_Video = null;


/******************************************
* function: PTZ Control
* pthis:	Button
* isUp:		(mouse status)0-Down,1-Up,2-Out
*******************************************/

function ptzControl(pthis,isUp){
	$obj=$(pthis);
	var nSpeed = $("#ptzSpeed").slider("getValue");
	var szPtzID=$obj.attr("id");
	if(isUp==1)
	{
		ptzStop(szPtzID, nSpeed);
	}
	else if(isUp==2)
	{
	}
	else if(isUp == 3)
	{
	}	
	else if(isUp == 0)
	{
		switch(szPtzID){
			case "ptzUp":
				postPTZCtrl("up_start", nSpeed);
			break;
			case "ptzDown":
				postPTZCtrl("down_start", nSpeed);
			break;
			case "ptzLeft":
				postPTZCtrl("left_start", nSpeed);
			break;
			case "ptzRight":
				postPTZCtrl("right_start", nSpeed);
			break;
			case "ptzLeftUp":
				postPTZCtrl("leftup_start", nSpeed);
			break;
			case "ptzRightUp":
				postPTZCtrl("rightup_start", nSpeed);
			break;
			case "ptzLeftDown":
				postPTZCtrl("leftdown_start", nSpeed);
			break;
			case "ptzRightDown":
				postPTZCtrl("rightdown_start", nSpeed);
			break;
			case "ptzFocusIn":
				postPTZCtrl("focusadd_start", 0);
			break;
			case "ptzFocusOut":
				postPTZCtrl("focusdec_start", 0);
			break;
			case "ptzIrisPlus":
				postPTZCtrl("irisadd_start", 0);
			break;
			case "ptzIrisMinus":
				postPTZCtrl("irisdec_start", 0);
			break;
			case "ptzZoomIn":
				postPTZCtrl("zoomadd_start", 0);
			break;
			case "ptzZoomOut":
				postPTZCtrl("zoomdec_start", 0);
			break;
			case "ptzAutoId":
				
			break;
		}
	}
}

function ptzStop(szPtzID, nSpeed){
	switch(szPtzID){
		case "ptzUp":
			postPTZCtrl("up_stop", nSpeed);
		break;
		case "ptzDown":
			postPTZCtrl("down_stop", nSpeed);
		break;
		case "ptzLeft":
			postPTZCtrl("left_stop", nSpeed);
		break;
		case "ptzRight":
			postPTZCtrl("right_stop", nSpeed);
		break;
		case "ptzLeftUp":
			postPTZCtrl("leftup_stop", nSpeed);
		break;
		case "ptzRightUp":
			postPTZCtrl("rightup_stop", nSpeed);
		break;
		case "ptzLeftDown":
			postPTZCtrl("leftdown_stop", nSpeed);
		break;
		case "ptzRightDown":
			postPTZCtrl("rightdown_stop", nSpeed);
		break;
		case "ptzFocusIn":
			postPTZCtrl("focusadd_stop", 0);
		break;
		case "ptzFocusOut":
			postPTZCtrl("focusdec_stop", 0);
		break;
		case "ptzIrisPlus":
			postPTZCtrl("irisadd_stop", 0);
		break;
		case "ptzIrisMinus":
			postPTZCtrl("irisdec_stop", 0);
		break;
		case "ptzZoomIn":
			postPTZCtrl("zoomadd_stop", 0);
		break;
		case "ptzZoomOut":
			postPTZCtrl("zoomdec_stop", 0);
		break;
		//case "ptzAutoId":
			//postPTZCtrl("autoscan_stop", 0);
		//break;
	}	
}

function barControl(pthis){
	var ret, msg;
	
	$obj=$(pthis);
	var szPtzID=$obj.attr("id");
	switch(szPtzID){	
		case "streamType":
			bStreamType = !bStreamType;
			getVideoEncodeParam();
		break;
		case "preset":
			postPTZCtrl('preset_set', eval($("#presetNum").combobox("getValue")));
		break;
		case "preclear":
			postPTZCtrl('preset_clean', eval($("#presetNum").combobox("getValue")));
		break;
		case "prerun":
			postPTZCtrl('preset_call', eval($("#presetNum").combobox("getValue")));
		break;		
		case "voice":
			if (g_Video == null) {
				return;
			}
			if(!g_Video.muted){
				g_Video.muted = true;
				$("#voice").removeClass("voice-enable");
				$("#voice").attr("title", getNodeValue("laVoice"));
			}else{
				g_Video.muted = false;
				$("#voice").addClass("voice-enable");
				$("#voice").attr("title", getNodeValue("jsVoicing"));
			}
		break;
		case "full":
			handleFullscreen();
		break;
	}

}

function checkMuted()
{
	if(g_Video.muted){
		$("#voice").removeClass("voice-enable");
		$("#voice").attr("title", getNodeValue("laVoice"));
	}else{
		$("#voice").addClass("voice-enable");
		$("#voice").attr("title", getNodeValue("jsVoicing"));
	}
}

function changeView(stEnvEncode){
	var uri = null, nPort, szProtocol;
	
	releasePlayer();
	if (bStreamType) {
		$("#streamType").removeClass("mstream");
		$("#streamType").addClass("sstream");
	} else {
		$("#streamType").removeClass("sstream");
		$("#streamType").addClass("mstream");
	}
	
	$('#streamType').attr('title', "");
	
	if (!stEnvEncode.hasOwnProperty("stMaster") && !stEnvEncode.hasOwnProperty("stSlave")) {
		return;
	}
	
	if ((bStreamType == 0 && stEnvEncode.stMaster && stEnvEncode.stMaster.emVideoCodec != 5)) {
		$.messager.alert(getNodeValue('jsWarning'), getNodeValue('jsOnlyPreviewMsg'), 'error');
		return;
	}
	
	if (bStreamType == 1 && stEnvEncode.stSlave && stEnvEncode.stSlave.emVideoCodec != 5) {
		$.messager.alert(getNodeValue('jsWarning'), getNodeValue('jsOnlyPreviewMsg'), 'error');
		return;
	}
	
	nPort = 8088;
	if (window.parent.g_stNetWork != null && window.parent.g_stNetWork.stNetPort != null && window.parent.g_stNetWork.stNetPort.wPortWs != null) {
		nPort = window.parent.g_stNetWork.stNetPort.wPortWs;
	}
	
	if (g_protocol == "https:") {
		szProtocol = "wss://";
		nPort -= 1;
	} else {
		szProtocol = "ws://";
	}
	
	g_Wfs = new Wfs();
	if(bStreamType){
		uri = szProtocol + g_hosturl + ":" + nPort + "/" + s_stStreamName.stSlave.szStreamName;
		//$("#streamType").removeClass("mstream");
		//$("#streamType").addClass("sstream");
		$('#streamType').attr('title', getNodeValue('laSubStream'));
	}else{
		uri = szProtocol + g_hosturl + ":" + nPort + "/" + s_stStreamName.stMaster.szStreamName;
		//$("#streamType").removeClass("sstream");
		//$("#streamType").addClass("mstream");
		$('#streamType').attr('title', getNodeValue('laMainStream'));
	}
	
	g_Wfs.attachMedia(g_Video, uri);
}

function initPTZ()
{
	// direction
	$(".ptz").each(function(){
			var $obj=$(this);
			$obj.mouseup(function(){ ptzControl(this,1); })
			//.mouseout(function(){ ptzControl(this,2); })
			.mousedown(function(){ ptzControl(this,0); })
			//.click(function(){ ptzControl(this,3); });
			});
	$("#ptzAutoId").click(function(){
		postPTZCtrl("go_home", 0);		
	});
}

function initMenuBar()
{
	$(".toolbar").each(function(){
			var $obj=$(this);
			$obj.click(function(){ barControl(this); });
			});
	/*$(".aid").each(function(){
			var $obj=$(this);
			$obj.click(function(){ barControl(this); });
			});*/
	$(".trackbtn").each(function(){
			var $obj=$(this);
			$obj.click(function(){ barControl(this); });
			})
}

function initPage(){
	var stData = new Array();
	
	$('#ptzLeftUp').attr('title', getNodeValue('laLeftUp'));
	$('#ptzUp').attr('title', getNodeValue('laUp'));
	$('#ptzRightUp').attr('title', getNodeValue('laRightUp'));
	$('#ptzZoomOut').attr('title', getNodeValue('laZoomOut'));
	//$('#laZoom').attr('title', getNodeValue('laZoomTip'));
	$('#ptzZoomIn').attr('title', getNodeValue('laZoomIn'));
	$('#ptzLeft').attr('title', getNodeValue('laLeft'));
	$('#ptzAutoId').attr('title', getNodeValue('jsAutoScan'));
	$('#ptzRight').attr('title', getNodeValue('laRight'));
	$('#ptzFocusOut').attr('title', getNodeValue('laFocusOut'));
	//$('#laFocus').attr('title', getNodeValue('laFocusTip'));
	$('#ptzFocusIn').attr('title', getNodeValue('laFocusIn'));
	$('#ptzLeftDown').attr('title', getNodeValue('laLeftDown'));
	$('#ptzDown').attr('title', getNodeValue('laDown'));
	$('#ptzRightDown').attr('title', getNodeValue('laRightDown'));
	$('#ptzIrisPlus').attr('title', getNodeValue('laIrisPlus'));
	$('#laIris').attr('title', getNodeValue('laIrisTip'));
	$('#ptzIrisMinus').attr('title', getNodeValue('laIrisMinus'));
	$('#speedTip').attr('title', getNodeValue('laSpeed'));
	$('#voice').attr('title', getNodeValue('laVoice'));
	$('#full').attr('title', getNodeValue('laFull'));
	$('.edit').attr('title', getNodeValue('laEdit'));
	$('.delete').attr('title', getNodeValue('laDelete'));
	$('.start').attr('title', getNodeValue('laStart'));
	//$('.stop').attr('title', getNodeValue('laStop'));
	$('#streamType').attr('title', getNodeValue('laMainStream'));
	
	stData = [];
	for(var i = 0; i < 255; i++){
		stData.push({'value': i, 'text': i.toString()});	
	}
	$("#presetNum").combobox({
		//require: true,
		//min: 0,
		//max: 254,
		//missingMessage: getNodeValue('jsmissingMessage'),
		panelMaxHeight: 200,
		panelHeight:'auto',
		invalidMessage: getNodeValue('jspresetNum'),
		tipPosition: 'right',
		validType: 'numRange[0, 254]', 
		textField: 'text',
		valueField: 'value',
		data: stData,
		value: 0
	});
	
	stData = [];
	stData.push({'value': 2, 'text': getNodeValue('laAuto')}, {'value': 3, 'text': getNodeValue('laManual')}, {'value': 4, 'text': getNodeValue('laOnePush')});
	$('#emAFMode').combobox({
		valueField: 'value',
		textField: 'text',
		editable:false,	
		data: stData,
		panelHeight:'auto',
		value: 2,
		onSelect: function(record){
			changeAFMode(record.value);
			setVParam({
				setType:'"stAF": {"emAFMode"',
				arg: [record.value],
				key: "}"
			});
		}					  
	});	
	
	$("#presetNum").combobox('textbox').keypress(function (e) { 
		if (e.which == 45) {
			return ($(this).val().indexOf("-") == -1 ? true : false);
		}
		var c = String.fromCharCode(e.which);

		if ((e.which >= 48 && e.which <= 57 && e.ctrlKey == false && e.shiftKey == false) || e.which == 0 || e.which == 8) {
			return true;
		} else {
			if (e.ctrlKey == true && (e.which == 99 || e.which == 118)) {
				return true;
			} else {
				return false;
			}
		}
	}).blur(function (e){
		var value = parseInt($("#presetNum").combobox('getValue'));
		if(isNaN(value) || (value > 254 || value < 0)){
			$("#presetNum").combobox('setValue', 0)	;
		}		
	});	
	
	g_Video = document.getElementById("preview");
	g_Video.addEventListener('contextmenu', function (e) { e.preventDefault(); });
	g_Video.muted = true;
}

function changeAFMode(mode){
	if(mode == '3'){		
		setDisplay("ptzFocusInDisable", 0);
		setDisplay("ptzFocusIn", 1);
		setDisplay("ptzFocusOutDisable", 0);
		setDisplay("ptzFocusOut", 1);		
	}
	else{
		setDisplay("ptzFocusInDisable", 1);
		setDisplay("ptzFocusIn", 0);
		setDisplay("ptzFocusOutDisable", 1);
		setDisplay("ptzFocusOut", 0);
	}
}

function InitMsg(){
	$.extend($.fn.validatebox.defaults.rules,{
			numRange: {
				validator: function(value, param){
					if((param[1] < value || value < param[0]))
						return false;
					else
						return true;
			},
			message: 'Please input the range'
		}		 
	});
}

$(window).load(function(){
	var nRetVal;
	var stVersion = null;
	
	ChangeLanguage("../xml/live.xml", window.parent.m_szLanguage);
	$.messager.defaults = {ok: getNodeValue('jsConfirm'), cancel: getNodeValue('jsCancel')};
	initPage();
	initPTZ();
	initMenuBar();
	InitMsg();
	
	s_stDevAttr = window.parent.g_stDevAttr;
	s_stStreamName = window.parent.g_stStreamName;

	updateAFMode();
	
	if (isSupportedMediaSource()) {
		$("#jsMSNotSupport").hide();
	} else {
		//$("#jsMSNotSupport").show();
		$("#preview").hide();
		$("#trToolbar").hide();
		alert(getNodeValue("jsMSNotSupport"));
		return 0;
	}
	
	bStreamType = 0;
	getVideoEncodeParam();
	
	stVersion = window.parent.g_stVersion;

	if (stVersion != null && stVersion.hasOwnProperty("dwAFVersion")) {
		updateAFMode();
	} else {
		setDisplay("trFocus", 0);
		setDisplay("divFocusMode", 0);
		setDisplay("ptzAutoId", 0);
	}
	
	
});

function updateAFMode(){
	$.ajax({
		url: "/ajaxcom", 
		dataType: "json",
		cache : false,
		data: {szCmd:'{"GetEnv":{"VideoParam":{"nChannel":-1}}}'}, 
		success: function(data){
			if(data.nRetVal == 0)
			{
				var value = data.stValue[0].stAF.emAFMode;
				$('#emAFMode').combobox('setValue', value);				
				changeAFMode(value);
			}			
		},
		error : function(XMLHttpRequest, textStatus, errorThrown){
		}
    });	
}

function getAudioParam(){
	$.ajax({
		url: "/ajaxcom", 
		dataType: "json",
		cache : false,
		data: {szCmd:'{"GetEnv":{"Audio":{}}}'}, 
		success: function(data){
			if(data.nRetVal != 0)
			{
				return;
			}
			stEnvAudio = data.stValue;
			
		},
		error : function(XMLHttpRequest, textStatus, errorThrown){
		}
    });
}

function getVideoEncodeParam(){
	var stEnvEncode;
	
	$.ajax({
		type: "post",
		url: "/ajaxcom", 
		dataType: "json",
		cache : false,
		data: {szCmd:'{"GetEnv":{"VideoEncode":{"nChannel":-1}}}'}, 
		success: function(data){
			if(data.nRetVal != 0)
			{
				return;
			}
			
			stEnvEncode = data.stValue[0];
			changeView(stEnvEncode);
		},
		error : function(XMLHttpRequest, textStatus, errorThrown){
		}
	});
}

function getSDRecordState() {
	$.ajax({
        url: "/ajaxcom",
        dataType: "json",
        cache : false,
        data: {szCmd:'{"QueryState":{"GetSDRecordSTATE":{}}}'},
        success: function(data){
            if(data.nRetVal != 0)
            {
                return;
            }
			//alert(JSON.stringify(data.stValue));
			if(bStreamType == 0 && (data.stValue.bRecordState & 1)) {
				$('#sdrecord').addClass("record-enable");
				$('#sdrecord').attr('title', getNodeValue('jsRecording'));
			} else if(bStreamType == 1 && (data.stValue.bRecordState & (1 << 1))) {
				$('#sdrecord').addClass("record-enable");
				$('#sdrecord').attr('title', getNodeValue('jsRecording'));
			} else {
				$('#sdrecord').removeClass("record-enable");
				$('#sdrecord').attr('title', szRecordMsg);
			}
        },
        error : function(XMLHttpRequest, textStatus, errorThrown){
			//showMessage(getNodeValue('jsQuerySDRecordStateFailed'));
        }
    });
}

$(window).unload(function(){
	releasePlayer();
});

function releasePlayer(){	
	if(g_Wfs != null)
	{		
		g_Wfs.destroy();
		g_Wfs = null;
	}
}

// Check if video is currently in fullscreen mode
var isFullScreen = function () 
{
	return !!(video.fullScreen || video.webkitIsFullScreen || video.mozFullScreen || video.msFullscreenElement || video.fullscreenElement);
}

function handleFullscreen () 
{
	if (g_Video == null)
	{
		return;
	}
	
	/*if (bFullScreen) 
	{
		if (g_Video.exitFullscreen) g_Video.exitFullscreen();
		else if (g_Video.mozCancelFullScreen) g_Video.mozCancelFullScreen();
		else if (g_Video.webkitCancelFullScreen) g_Video.webkitCancelFullScreen();
		else if (g_Video.msExitFullscreen) g_Video.msExitFullscreen();
		//bFullScreen = false;
	}
	else*/ 
	{
		if (g_Video.requestFullscreen) g_Video.requestFullscreen();
		else if (g_Video.mozRequestFullScreen) g_Video.mozRequestFullScreen();
		else if (g_Video.webkitRequestFullScreen) g_Video.webkitRequestFullScreen();
		else if (g_Video.msRequestFullscreen) g_Video.msRequestFullscreen();
		//bFullScreen = true;
	}
}

$(window).resize(function () {
　　checkMuted();
});