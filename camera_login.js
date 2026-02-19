var m_szLanguage = "cn";
var m_szRemPwd = null;
var m_szUserName = null;
var m_szPassword = null;
var stEnvSysAttr = null;

/**********************************
功能: 初始化界面
***********************************/
function InitLogin()
{
	if(!(document.cookie || navigator.cookieEnabled)) //若cookie没有启用的情况下
    {
		alert(getNodeValue('CookieTips'));
		return;
	}
	m_szLanguage = $.cookie('language');
	if(m_szLanguage == null)				//如果直接到登录界面，也获取一下语言
	{
		if (navigator.appName == "Netscape" || navigator.appName == "Opera")
		{
			var sysLanguage= navigator.language.toLowerCase();
		}
		else
		{
			var sysLanguage= navigator.browserLanguage.toLowerCase();
		}
		if(sysLanguage == "zh-cn") 
		{
			m_szLanguage = "cn";
			$.cookie('language', 'cn');	
		}
		else if(sysLanguage == "zh-tw") 
		{
			m_szLanguage = "zh-tw";
			$.cookie('language', 'zh-tw');	
		}
		else
		{ 
			m_szLanguage = "en";
			$.cookie('language', 'en');
		}
	}

	$.ajax({
		url: "/ajaxcom", 
		dataType: "json",
		cache : false,
		data: {szCmd:'{"GetEnv":{"SysAttr":{"nChannel":-1}}}'}, 
		success: function(data){
			if(data.nRetVal != 0)
			{
				loadLanguage();
				$.messager.show({
					title: getNodeValue('laLoadParam'),
					msg: getNodeValue('lanLanguageErr'),
					showType:'show'
				});
				return;
			}
			stEnvSysAttr = data.stValue;
			var sysLanguage = stEnvSysAttr.nLanguage;
			
			if(sysLanguage == 2)
			{ 
				m_szLanguage = "en";
				$.cookie('language', 'en');
			}
			else if (sysLanguage == 1)
			{
				m_szLanguage = "zh-tw";
				$.cookie('language', 'zh-tw');	
			}
			else
			{
				m_szLanguage = "cn";
				$.cookie('language', 'cn');	
			}
			loadLanguage();
		},
		error : function(XMLHttpRequest, textStatus, errorThrown){
			loadLanguage();
			$.messager.show({
				title: getNodeValue('laLoadParam'),
				msg: getNodeValue('lanLanguageErr'),
				showType:'show'
			});
		}
	});
}

function loadLanguage(){
	ChangeLanguage("../xml/login.xml", m_szLanguage);		
	document.title = getNodeValue('lalogin');

	$('#login').linkbutton({
		text: getNodeValue('lalogin'),
		iconCls: 'icon-ok',
		onClick: function(){
			loginClick();	
		}
	});
}

function changeLoginLan(targ, index){
	if(stEnvSysAttr != null){
		stEnvSysAttr.nLanguage	= index;
		
		var szParam = Object();
		szParam.SetEnv = Object();
		szParam.SetEnv.SysAttr = Object();
		szParam.SetEnv.SysAttr = stEnvSysAttr;
		$.ajax({
			url: "/ajaxcom", 
			dataType: "json",
			cache : false,
			data: {szCmd: JSON.stringify(szParam)}, 
			success: function(data, textStatus){
				if(data.nRetVal != 0){
					$.messager.show({
						title: getNodeValue('laSetParam'),
						msg: getNodeValue('laSetLanguageErr'),
						showType:'show'
					});
				}
			},
			error : function(XMLHttpRequest, textStatus, errorThrown){
				$.messager.show({
					title: getNodeValue('laSetParam'),
					msg: getNodeValue('laSetLanguageErr'),
					showType:'show'
				});
			}
		});
	}
	
	if(index == 2){
		m_szLanguage = 'en';
		$.cookie('language', 'en');
	}
	else if (index == 1){
		m_szLanguage = 'zh-tw';
		$.cookie('language', 'zh-tw');	
	}
	else {
		m_szLanguage = 'cn';
		$.cookie('language', 'cn');	
	}

	eval(targ+".location='./login.asp'");
}

function pageload(){
	
	InitLogin();
	
	$("#simplifiedchinese").click(function(){changeLoginLan('parent', 0);});
	$("#traditionalchinese").click(function(){changeLoginLan('parent', 1);});
	$("#english").click(function(){changeLoginLan('parent', 2);});
	//$("#franch").click(function(){changeLoginLan('parent', 11);});
	
	$("#edtUserName").textbox({
		//prompt: getNodeValue("lausername")
	}).textbox('textbox').keypress(function (e) { 
		var keyCode = e.keyCode ? e.keyCode : e.which ? e.which : e.charCode; 
		if (keyCode == 13){
			if($("#edtUserName").textbox('textbox').val() != ''){
				$("#edtPassword").textbox('textbox').focus();
			}
		} 
	});
	$("#edtUserName").textbox('textbox').focus();
	$("#edtPassword").textbox({
		//prompt: "Password"
	}).textbox('textbox').keypress(function (e) { 
		var keyCode = e.keyCode ? e.keyCode : e.which ? e.which : e.charCode; 
		if (keyCode == 13){ 
			loginClick();
		} 
	});	
}

function loginClick(){
	m_szUserName = $("#edtUserName").textbox('textbox').val();
	m_szPassword = $("#edtPassword").textbox('textbox').val();

	if(m_szUserName == ''){
		$.messager.show({
			title: getNodeValue('laLoginMsgTitle'),
			msg: getNodeValue('laLoginMsgContent'),
			showType:'show'
		});
		$("#edtUserName").textbox('textbox').val("");
		$("#edtPassword").textbox('textbox').val("")
		$("#edtUserName").textbox('textbox').focus();
		return;
	}
	$.ajax({
		url: "/login/login", 
		dataType: "json",
		cache : false,
		data: {username: m_szUserName, password: m_szPassword}, 
		success: function(data, textStatus){
			if(data.success == 1){					
				window.location.href = "/pages/main.asp";
				return;
			}
			$.messager.show({
				title: getNodeValue('laLoginErrMsgTitle'),
				msg: getNodeValue('laLoginErrMsgContent'),
				showType:'show'
			});
			$("#edtUserName").textbox("setValue", "");
			$("#edtPassword").textbox("setValue", "");
			$("#edtUserName").textbox('textbox').focus();			
		},
		error : function(XMLHttpRequest, textStatus, errorThrown){
			$.messager.show({
				title: getNodeValue('laLoginFailMsgTitle'),
				msg: getNodeValue('laLoginFailMsgContent'),
				showType:'show'
			});
		}
    });
}

function CheckKeyDown(event)
{
	event = event ? event : (window.event ? window.event : null);
	if(event.keyCode == 13)   
    {
    	if(navigator.appName == "Netscape" || navigator.appName == "Opera")
		{
			event.preventDefault();
		}
		else
		{
		    event.returnValue = false;    //非ie浏览器event无returnValue属性
		}      
		return;
     }
}
