#version 120
attribute vec4 a_position;
attribute vec4 a_color;

varying vec3 vColor; // specify a color output to the fragment shader

void main()
{
  gl_Position = vec4(a_position.xyz, 1.0);
  vColor = a_color.rgb;
}
